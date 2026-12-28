// FnhSpeech: speaks lines received on stdin through the running screen reader,
// using Prism (https://github.com/ethindp/prism).
//
// Why a separate process: Fear & Hunger ships a 32-bit NW.js, and Prism only
// publishes 64-bit Windows builds, so the game cannot load prism.dll itself.
// ScreenReaderAccess.js starts this program and talks to it over pipes.
//
// Protocol (UTF-8, one message per line):
//   in   I<text>   speak now, cutting off current speech
//        Q<text>   speak after whatever is being said
//        (end of input: the game closed, so exit)
//   out  R<name>   a screen reader is connected; send speech here
//        N         no screen reader; the game should use its own fallback
//        F<line>   this input line could not be spoken
//
// Build with speech/build.ps1. The compiler that ships with Windows only
// understands C# 5, so keep the syntax to that.

using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class FnhSpeech
{
    const string Dll = "prism.dll";
    const CallingConvention Cdecl = CallingConvention.Cdecl;

    [DllImport(Dll, CallingConvention = Cdecl)] static extern IntPtr prism_init(IntPtr config);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern void prism_shutdown(IntPtr context);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern UIntPtr prism_registry_count(IntPtr context);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern ulong prism_registry_id_at(IntPtr context, UIntPtr index);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern IntPtr prism_registry_name(IntPtr context, ulong id);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern IntPtr prism_registry_create(IntPtr context, ulong id);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern ulong prism_backend_get_features(IntPtr backend);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern int prism_backend_initialize(IntPtr backend);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern int prism_backend_speak(IntPtr backend, byte[] text, [MarshalAs(UnmanagedType.I1)] bool interrupt);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern int prism_backend_braille(IntPtr backend, byte[] text);
    [DllImport(Dll, CallingConvention = Cdecl)] static extern void prism_backend_free(IntPtr backend);

    // Real screen readers only. Leaving out SAPI/OneCore/UIA/clipboard keeps
    // Prism from talking over a reader it cannot drive (Narrator): with none of
    // these running, the game falls back to its aria-live regions instead.
    static readonly HashSet<string> Readers = new HashSet<string> {
        "NVDA", "JAWS", "ZDSR", "BoyPCReader", "PCTalker", "SenseReader",
        "SystemAccess", "WindowEyes", "ZoomText"
    };
    const ulong Available = 1UL << 0, Speak = 1UL << 2, Braille = 1UL << 4;
    const int DetectEveryMs = 2000;

    static readonly Queue<string> pending = new Queue<string>();
    static bool inputClosed;
    static StreamWriter output;

    static IntPtr context, backend;
    static bool brailleSupported;
    static bool toldNoReader;
    static int lastDetect;

    // The JAWS interface is a COM object, and Prism leaves initializing COM on
    // the calling thread to the host. All Prism calls happen on this thread.
    [STAThread]
    static int Main()
    {
        output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
        output.AutoFlush = true;

        context = prism_init(IntPtr.Zero);
        if (context == IntPtr.Zero) return 1;

        var reader = new Thread(ReadInput);
        reader.IsBackground = true;
        reader.Start();

        try
        {
            Detect();
            string line;
            while ((line = NextLine()) != null) Say(line);
        }
        catch (IOException) { } // the game went away while we were writing to it
        Disconnect();
        prism_shutdown(context);
        return 0;
    }

    static void ReadInput()
    {
        var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        try
        {
            string line;
            while ((line = input.ReadLine()) != null)
            {
                if (line.Length < 2) continue;
                lock (pending)
                {
                    // An interrupting line would cut off everything before it
                    // anyway, so do not even start on what is still waiting.
                    if (line[0] == 'I') pending.Clear();
                    pending.Enqueue(line);
                    Monitor.Pulse(pending);
                }
            }
        }
        catch (IOException) { }
        lock (pending)
        {
            inputClosed = true;
            Monitor.Pulse(pending);
        }
    }

    // The next line to speak, or null once the game has closed. While no reader is
    // connected, wakes up regularly to look for one.
    static string NextLine()
    {
        while (true)
        {
            lock (pending)
            {
                if (pending.Count == 0 && !inputClosed)
                    Monitor.Wait(pending, backend == IntPtr.Zero ? DetectEveryMs : Timeout.Infinite);
                if (inputClosed) return null;
                if (pending.Count > 0) return pending.Dequeue();
            }
            if (backend == IntPtr.Zero) Detect();
        }
    }

    static void Say(string line)
    {
        byte[] text = Encoding.UTF8.GetBytes(line.Substring(1) + "\0");
        bool interrupt = line[0] == 'I';

        if (backend != IntPtr.Zero && TrySpeak(text, interrupt)) return;

        // Prism never reconnects by itself: a restarted (or replaced) reader
        // needs a new backend. Try that once before giving the line back.
        bool wasConnected = backend != IntPtr.Zero;
        Disconnect();
        if (wasConnected || unchecked(Environment.TickCount - lastDetect) >= DetectEveryMs) Detect();
        if (backend != IntPtr.Zero && TrySpeak(text, interrupt)) return;

        Disconnect();
        TellNoReader();
        output.WriteLine("F" + line);
    }

    static bool TrySpeak(byte[] text, bool interrupt)
    {
        if (prism_backend_speak(backend, text, interrupt) != 0) return false;
        // Braille may fail just because no display is attached; the line was
        // spoken, so that is not an error.
        if (brailleSupported) prism_backend_braille(backend, text);
        return true;
    }

    static void Detect()
    {
        lastDetect = Environment.TickCount;
        ulong count = (ulong)prism_registry_count(context);
        for (ulong i = 0; i < count; i++)
        {
            ulong id = prism_registry_id_at(context, (UIntPtr)i);
            string name = Marshal.PtrToStringAnsi(prism_registry_name(context, id));
            if (name == null || !Readers.Contains(name)) continue;

            IntPtr candidate = prism_registry_create(context, id);
            if (candidate == IntPtr.Zero) continue;
            const ulong required = Available | Speak;
            if ((prism_backend_get_features(candidate) & required) == required &&
                prism_backend_initialize(candidate) == 0)
            {
                backend = candidate;
                // ZDSR only knows about its braille support once initialized.
                brailleSupported = (prism_backend_get_features(candidate) & Braille) != 0;
                toldNoReader = false;
                output.WriteLine("R" + name);
                return;
            }
            prism_backend_free(candidate);
        }
        TellNoReader();
    }

    static void TellNoReader()
    {
        if (toldNoReader) return;
        toldNoReader = true;
        output.WriteLine("N");
    }

    static void Disconnect()
    {
        if (backend == IntPtr.Zero) return;
        prism_backend_free(backend);
        backend = IntPtr.Zero;
    }
}
