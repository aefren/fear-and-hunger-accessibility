/**
 * ScreenReaderAccess plugin
 * Provides screen readers access to text in the game
 * Author: Craig Brett
 */

(function() {
    var maxNumOfLogEntries = 20;

    var lastLogMessage = null;

    var _srMapPaused = false;

    // New Game character-select screen (Map010) is built entirely from Show Picture
    // commands: each class name + description is an image (text_<class>.rpgmvp) shown
    // as Picture ID 7, with no Window text, so nothing is announced. We map the
    // picture name to the text transcribed verbatim from those images and announce it
    // from the Game_Picture.prototype.show hook below.
    //
    // A translation mod (see isSpanishTranslation) replaces those images with
    // translated ones but keeps the same picture filenames, so the picture name we
    // key off is unchanged -- we just pick the matching transcription per language.
    // Detection is by the INSTALLED game data (System.json terms), not the OS/system
    // locale: a player on an English Windows running the Spanish patch gets Spanish
    // here. Add a new language by adding another map plus a signal in the helper.
    var characterSelectDescriptionsEn = {
        "text_mercenary": "Mercenary. Mercenary, thief, assassin... Whatever brings the silver to the table. Mercenary is known for his dirty tactics in battle and crafty ways of gaining the advantage.",
        "text_knight": "Knight. Knight with pure and righteous ways of the warrior. Having been trained for combat since a child, knight excels in close combat and with different weaponry.",
        "text_darkpriest": "Dark Priest. Bearing no burden on such things as morality and ethics, gives dark priest an edge in blood magic. However, devoting oneself to magic has left his physical body weak.",
        "text_outlander": "Outlander. Hardened in the freezing winds of the north, outlander is an epitome of survival. He knows all the tricks to stay alive even in the most impossible of situations."
    };

    var characterSelectDescriptionsEs = {
        "text_mercenary": "Mercenario. Mercenario, ladrón, asesino... Cualquier cosa que le de ganancias de plata. El mercenario es conocido por sus tácticas sucias en la batalla y sus astutas formas de obtener ventaja.",
        "text_knight": "Caballero. Un caballero con una senda pura y justa de guerrero. Ha sido entrenada para el combate desde niña, lo que le permite destacar en el combate cuerpo a cuerpo con diferentes tipos de armas.",
        "text_darkpriest": "Sacerdote Oscuro. Sin preocuparse por cuestiones de moralidad o ética, el sacerdote oscuro obtiene ventaja con su magia de sangre. Sin embargo, entregarse por completo a la magia ha debilitado su cuerpo físico.",
        "text_outlander": "Forastero. Forjado en los vientos helados del norte, el forastero es el epítome de la supervivencia. Conoce todos los trucos para mantenerse con vida incluso en las situaciones más difíciles e imposibles."
    };

    // Which transcription to speak depends on the game data actually installed, not
    // the OS locale. System.json's `locale` stays en_US even under the Spanish patch,
    // but the translated combat commands do change: terms.commands[0] is "Fight" in
    // the original and "Luchar" in the Spanish translation. $dataSystem is loaded
    // (and never changes) by the time this screen can appear, so we cache the check.
    var _isSpanishTranslation = null;
    function isSpanishTranslation() {
        if (_isSpanishTranslation === null) {
            _isSpanishTranslation = !!($dataSystem && $dataSystem.terms &&
                $dataSystem.terms.commands && $dataSystem.terms.commands[0] === 'Luchar');
        }
        return _isSpanishTranslation;
    }

    // The mod's own words, in the language of the installed game.
    function tr(en, es) {
        return isSpanishTranslation() ? es : en;
    }

    // Battle results the game never shows (its battle log is switched off) and only
    // this plugin speaks. That is why the Spanish translation left them in English.
    // Used for speech alone; anything the game does draw keeps its own text.
    var spanishBattleMessages = {
        actionFailure: ["There was no effect on %1!", "¡No tiene efecto en %1!"],
        actorDamage: ["%1 took %2 damage!", "¡%1 recibe %2 de daño!"],
        actorDrain: ["%1 was drained of %2 %3!", "¡A %1 le drenan %3 de %2!"],
        actorGain: ["%1 gained %2 %3!", "¡%1 gana %3 de %2!"],
        actorLoss: ["%1 lost %2 %3!", "¡%1 pierde %3 de %2!"],
        actorNoDamage: ["%1 took no damage!", "¡%1 no recibe daño!"],
        actorNoHit: ["Miss! %1 took no damage!", "¡Fallo! ¡%1 no recibe daño!"],
        actorRecovery: ["%1 recovered %2 %3!", "¡%1 recupera %3 de %2!"],
        evasion: ["%1 evaded the attack!", "¡%1 esquiva el ataque!"],
        magicEvasion: ["%1 nullified the magic!", "¡%1 anula la magia!"]
    };
    var spokenMessages = null;

    // Run build() with the untranslated messages above swapped for Spanish ones.
    function withSpokenMessages(build) {
        if (!isSpanishTranslation()) return build();
        var terms = $dataSystem.terms;
        var original = terms.messages;
        if (!spokenMessages) {
            spokenMessages = Object.assign({}, original);
            Object.keys(original).forEach(function(id) {
                // enemyDamage, enemyLoss... share the wording of their actor twin
                var entry = spanishBattleMessages[id.replace(/^enemy/, 'actor')];
                if (entry && original[id] === entry[0]) spokenMessages[id] = entry[1];
            });
        }
        terms.messages = spokenMessages;
        try {
            return build();
        } finally {
            terms.messages = original;
        }
    }

    // nice easy way to specify the css
    var srOnlyCss = `position: absolute; 
        width: 1px; 
        height: 1px; 
        position: absolute; 
        padding: 0; 
        margin: -1px; 
        overflow: hidden; 
        border: 0;`;

    function createSrAnnounceElement() {
        var srOnlyElement = document.createElement('div');
        srOnlyElement.id = "sr-announce";
        srOnlyElement.setAttribute('aria-live', 'polite');
        srOnlyElement.setAttribute('aria-atomic', 'true');
        srOnlyElement.setAttribute('style', srOnlyCss);
        document.body.appendChild(srOnlyElement);
    }

    // a second live region that interrupts whatever the screen reader is currently
    // saying, for fast navigation where waiting for the previous text to finish is
    // too slow (e.g. arrowing quickly through the character-select screen).
    function createSrAssertiveElement() {
        var srOnlyElement = document.createElement('div');
        srOnlyElement.id = "sr-announce-assertive";
        srOnlyElement.setAttribute('aria-live', 'assertive');
        srOnlyElement.setAttribute('aria-atomic', 'true');
        srOnlyElement.setAttribute('style', srOnlyCss);
        document.body.appendChild(srOnlyElement);
    }

    function createSrLogElement() {
        var logElement = document.createElement('div');
        logElement.id = "sr-log";
        logElement.setAttribute('style', srOnlyCss);
        document.body.appendChild(logElement);
    }

    function getSrElement() {
        return document.getElementById('sr-announce');
    }

    function getSrAssertiveElement() {
        return document.getElementById('sr-announce-assertive');
    }

    function getSrLogElement() {
        return document.getElementById('sr-log');
    }

    function sanitizeForScreenReader(text) {
        // a bunch of these may be Yanfly only, will need a non-Yanfly game to verify
        var displayEscapeCharactersRegex = /[\{\}^]/g;
        var colourOnlyRegex = /\\*c\[\d+\]/g;
        var resetColorRegex = /RESETCOLOR/g;
        // An icon is decoration in front of a name ("\I[180]Blue vial"). Callers that
        // want it spoken have already swapped it for a name (replaceIconsWithNames).
        // Must run while the escape character is still there to anchor the match.
        var iconRegex = /[\x1b\\]+I\[\d+\]/gi;
        var unprintableSymbolsRegex = /[]/g;
        return text
            .replace("<WordWrap>", " ")
            .replace("<SIMPLE>", " ")
            .replace("<CENTER>", " ")
            .replace("<br>", " ")
            .replace("<BR>", " ")
            .replace(resetColorRegex, "")
            .replace(iconRegex, "")
            .replace(unprintableSymbolsRegex, "")
            .replace(displayEscapeCharactersRegex, "")
            .replace(colourOnlyRegex, "");
    }

    function sanitizeNameBoxText(text) {
        // Yanfly nameboxes come with their own weird formats and no convenient way of just having the plaintext
        var colourOnlyRegex = /\\{1,2}c\[\d+\]/g;
        // have spotted these in the wild where an unprintable character takes over from the "\"
        var malformedColourRegex = /[^ -~]{1,2}c\[\d+\]/g;
        var loneColourRegex = /\\{1,2}c/g;
        var resetColourRegex = /RESETCOLOR/g;
        var nonAlphaNumericOrPunctuationRegex = /[^\w.,?!*_ -]+/g;
        return text
            .replace(colourOnlyRegex, "")
            .replace(malformedColourRegex, "")
            .replace(loneColourRegex, "")
            .replace(resetColourRegex, "")
            .replace(nonAlphaNumericOrPunctuationRegex, "");
    }

    function replaceIconsWithNames(text) {
        var iconRegex = /\\{1,2}[iI]\[(\d+)\]/g;
        return text
            .replace(iconRegex, function (match, iconIndex) {
                var name = findNameByIconIndex(iconIndex);
                if (name) {
                    return name + " ";
                } else {
                    return "";
                }
            });
    }

    function findNameByIconIndex(iconIndex) {
        // since a call to icon will often just rely on the icon's position in the sprite sheet
        // and not necessarily come with any useful context, we have to do a reverse lookup in all the databases
        // to see if we can find the name of the item that the icon is for
        var databases = [
            $dataItems,
            $dataWeapons,
            $dataArmors,
            $dataSkills,
            $dataStates
        ];

        for (var db of databases) {
            var match = db.find(function(item) { return item != null && item.iconIndex == iconIndex });

            if (match) {
                return match.name;
            }
        }

        return null;
    }

    function addToLog(text) {
        var logContainer = getSrLogElement();
        if (logContainer.childElementCount >= maxNumOfLogEntries) {
            // remove the last log entry
            logContainer.removeChild(logContainer.childNodes.item(logContainer.childElementCount - 1));
        }

        if (text == lastLogMessage) {
            return; // duplicate log, possibly caused by override hierarchy
        }

        var entry = document.createElement('div');
        entry.innerText = text;
        logContainer.insertBefore(entry, logContainer.firstChild);
        lastLogMessage = text;
    }

    // Bug fix: a single shared pendingAnnounceTimer used to mean that any two
    // setTextTo() calls landing within the same 10ms window would have the
    // first cancelled by clearTimeout() before it ever reached the live
    // region — it was logged (addToLog) but never spoken. This is not
    // theoretical: RPG Maker's Game_Interpreter runs a synchronous while-loop
    // over event commands within one frame, so e.g. two "Change Items"
    // battle-loot commands in a row (killing a guard for a coin + a weapon,
    // 4.8) fire two setTextTo() calls back to back with zero delay between
    // them — only the second ("Received Meat cleaver") was ever announced,
    // silently swallowing the first ("Received Silver coin"). Same issue for
    // a hit that applies multiple states in one forEach (displayAddedStates).
    //
    // Fix: the polite region gets a real FIFO queue, so every distinct
    // message is eventually spoken in order — nothing is silently dropped.
    // Each queued message still gets the space-reset + 10ms-later-write cycle
    // (see below) so NVDA treats it as its own transition even if the text
    // happens to repeat. The assertive/interrupt region keeps the original
    // "newest wins, cancel whatever's pending" behaviour: it is used
    // deliberately for fast cursor navigation (character select, options,
    // menu status...) where jumping straight to the currently-focused entry
    // is the desired UX, not a queue of everything arrowed past.
    var politeQueue = [];
    var politeTimer = null;

    // Set when a save is loaded so the next fresh Scene_Map announces the area
    // name (the map-name window only opens on transfers, not on load). See the
    // DataManager.loadGame / Scene_Map.onMapLoaded hooks below.
    var pendingAreaAnnounceOnLoad = false;

    function drainPoliteQueue() {
        if (politeQueue.length === 0) {
            politeTimer = null;
            return;
        }
        var message = politeQueue.shift();
        var target = getSrElement();
        target.innerText = " ";
        politeTimer = setTimeout(function() {
            target.innerText = message;
            // Give NVDA a tick to observe this transition before the next
            // queued message overwrites it, so back-to-back announcements
            // are not coalesced into just the last one.
            politeTimer = setTimeout(drainPoliteQueue, 10);
        }, 10);
    }

    function queuePolite(formattedMessage) {
        politeQueue.push(formattedMessage);
        if (politeTimer === null) {
            drainPoliteQueue();
        }
    }

    // Drop anything queued/in-flight in the polite region so it can't speak
    // over (or after) an assertive interrupt.
    function stopPoliteQueue() {
        politeQueue = [];
        if (politeTimer) {
            clearTimeout(politeTimer);
            politeTimer = null;
        }
        getSrElement().innerText = "";
    }

    // Development log of everything spoken: when, through which output, and
    // whether it interrupts (I) or queues (Q). Only written if www/js/speech/speech.log
    // already exists; dev_install creates it, the players' installer does not.
    var speechLogPath = null;

    function openSpeechLog() {
        if (typeof require !== 'function' || !process.mainModule) return;
        var path = require('path');
        var file = path.join(path.dirname(process.mainModule.filename), 'js', 'speech', 'speech.log');
        if (!require('fs').existsSync(file)) return;
        speechLogPath = file;
        logSpeech('---- game started ' + new Date().toString());
        window.addEventListener('gamepadconnected', function(event) {
            logSpeech('gamepad connected: ' + event.gamepad.id + ', mapping "' + event.gamepad.mapping + '"');
        });
    }

    function logSpeech(entry) {
        if (!speechLogPath) return;
        var now = new Date();
        var time = now.toTimeString().slice(0, 8) + '.' + ('00' + now.getMilliseconds()).slice(-3);
        try {
            require('fs').appendFileSync(speechLogPath, time + ' ' + entry.replace(/\s+/g, ' ') + '\r\n');
        } catch (e) {
            speechLogPath = null; // never let the log get in the way of the game
        }
    }

    // Direct speech through Prism (see speech/FnhSpeech.cs). The game is 32-bit
    // and Prism is not, so a small helper process does the talking. While it has
    // a screen reader connected, everything is spoken there and the live regions
    // stay untouched -- using both would say everything twice. In every other
    // case (helper missing or crashed, Narrator, macOS, Linux) the live regions
    // carry on as they always have.
    var speechHelper = null;
    var speechHelperReady = false;

    function startSpeechHelper() {
        if (typeof require !== 'function' || process.platform !== 'win32') return;
        var path = require('path');
        var exe = path.join(path.dirname(process.mainModule.filename), 'js', 'speech', 'FnhSpeech.exe');
        if (!require('fs').existsSync(exe)) return;

        function stopped(reason) {
            if (speechHelper) logSpeech('helper stopped: ' + reason);
            speechHelper = null;
            speechHelperReady = false;
        }

        try {
            speechHelper = require('child_process').spawn(exe, [], {
                stdio: ['pipe', 'pipe', 'ignore'],
                windowsHide: true
            });
        } catch (e) {
            return logSpeech('helper did not start: ' + e);
        }
        speechHelper.on('error', stopped);
        speechHelper.on('exit', stopped);
        speechHelper.stdin.on('error', stopped);
        speechHelper.stdout.setEncoding('utf8');
        var partial = '';
        speechHelper.stdout.on('data', function(chunk) {
            var lines = (partial + chunk).split(/\r?\n/);
            partial = lines.pop();
            lines.forEach(function(line) {
                if (line) logSpeech('helper says ' + line);
                if (line[0] === 'R') {
                    speechHelperReady = true;
                } else if (line[0] === 'N') {
                    speechHelperReady = false;
                } else if (line[0] === 'F') {
                    // could not be spoken: say it the other way
                    speakThroughLiveRegions(line.slice(2), line[1] === 'I');
                }
            });
        });

        // F5 reloads the page inside the same process; let go of this helper
        // (it exits when its input closes) before the new page starts its own.
        window.addEventListener('unload', function() {
            if (!speechHelper) return;
            speechHelper.removeAllListeners();
            speechHelper.stdout.removeAllListeners();
            speechHelper.stdin.end();
        });
    }

    // Some windows announce the same entry several times within a frame or two;
    // hold an interruption back that long so only the last one is spoken (the
    // assertive live region does the same). Queued text must keep its place
    // behind it.
    var heldInterrupt = null;
    var heldInterruptTimer = null;
    var INTERRUPT_SETTLE_MS = 20;

    function sendHeldInterrupt() {
        clearTimeout(heldInterruptTimer);
        var line = heldInterrupt;
        heldInterrupt = null;
        if (!line || !speechHelper) return;
        logSpeech('prism I ' + line);
        speechHelper.stdin.write('I' + line + '\n');
    }

    function sendToSpeechHelper(line, interrupt) {
        if (interrupt) {
            clearTimeout(heldInterruptTimer);
            heldInterrupt = line;
            heldInterruptTimer = setTimeout(sendHeldInterrupt, INTERRUPT_SETTLE_MS);
        } else {
            sendHeldInterrupt();
            logSpeech('prism Q ' + line);
            speechHelper.stdin.write('Q' + line + '\n');
        }
    }

    function setTextTo(message, interrupt) {
        var formattedMessage = sanitizeForScreenReader(message);
        addToLog(formattedMessage);
        // whatever interrupts also outdates an opening entry not spoken yet
        if (interrupt) openingSelections = [];
        playerAdvancedAt = 0;

        // The helper would speak even while the game is in the background. Screen
        // readers ignore live regions there, so those take over: silent then, yet
        // still audible should hasFocus() ever be wrong.
        if (speechHelper && speechHelperReady && document.hasFocus()) {
            // The DOM used to collapse line breaks and indentation for us.
            var line = formattedMessage.replace(/[\s\x00-\x1f]+/g, ' ').replace(/ ([:.,])/g, '$1').trim();
            if (line) sendToSpeechHelper(line, interrupt);
            return;
        }

        speakThroughLiveRegions(formattedMessage, interrupt);
    }

    var assertiveTimer = null;
    function speakThroughLiveRegions(formattedMessage, interrupt) {
        logSpeech('aria  ' + (interrupt ? 'I ' : 'Q ') + (document.hasFocus() ? '' : '(background) ') + formattedMessage);
        if (interrupt) {
            stopPoliteQueue();
            if (assertiveTimer) {
                clearTimeout(assertiveTimer);
            }
            var target = getSrAssertiveElement();
            // Reset to a single space, then write the real text ~10ms later.
            // NVDA only re-announces a polite/atomic live region when its
            // content actually transitions; a same-tick clear+set (or an
            // empty-string reset) collapses to no net change, so identical
            // text — e.g. re-opening the status menu on the same actor —
            // stays silent. Resetting to a non-empty placeholder and writing
            // on a later tick guarantees two distinct transitions NVDA will
            // speak.
            target.innerText = " ";
            assertiveTimer = setTimeout(function() {
                target.innerText = formattedMessage;
                assertiveTimer = null;
            }, 10);
            return;
        }

        queuePolite(formattedMessage);
    }

    // Whether the player is moving a cursor right now, as opposed to a window
    // selecting its first entry as it opens. Moving on should cut off the entry
    // just left behind; a window that opens must not cut off what led to it (the
    // dialogue before a choice, the damage before the next battle command).
    // Window_BattleActor and friends replace the base method, so wrap every
    // definition. Counted, because an override may call the base one.
    var cursorMoves = 0;
    function cursorIsMoving() {
        return cursorMoves > 0;
    }
    [
        Window_Selectable, Window_ActorCommand, Window_BattleActor, Window_BattleEnemy
    ].forEach(function(windowClass) {
        var proto = windowClass.prototype;
        if (!proto.hasOwnProperty('processCursorMove')) return;
        var original = proto.processCursorMove;
        proto.processCursorMove = function() {
            cursorMoves++;
            try {
                return original.apply(this, arguments);
            } finally {
                cursorMoves--;
            }
        };
    });

    // Preload our plain WAVs separately from MV's Ogg/M4A game assets. A
    // missing cue in a manual installation must never block speech or the game.
    var firstCue = new Audio('js/speech/list-first.wav');
    var lastCue = new Audio('js/speech/list-last.wav');

    function playListBoundary(index, count) {
        if (count < 2 || !WebAudio._context) return;
        var cue = index === 0 ? firstCue : index === count - 1 ? lastCue : null;
        if (!cue || cue.readyState < 2 || cue.error) return;
        cue.volume = AudioManager.masterVolume * AudioManager.seVolume / 100;
        if (!cue.volume) return;
        firstCue.pause();
        lastCue.pause();
        cue.currentTime = 0;
        var playback = cue.play();
        if (playback) playback.catch(function() {}); // interrupted by faster navigation
    }

    function speakSelection(win, text, interrupt) {
        setTextTo(text, interrupt);
        if (!(win instanceof Window_NameInput)) {
            playListBoundary(win.index(), win.maxItems());
        }
    }

    // Announce the entry a window's cursor is on. While the player moves the
    // cursor, speak at once. A window that opens selects its entry two or three
    // times in a row (initialize, refresh, jump to the last used entry); wait for
    // that burst to settle and say only where the cursor ended up. Windows not in
    // use stay quiet: the engine re-selects their entry when they are activated,
    // and some re-select it as the player confirms, which must not be read again.
    // interruptOnOpen is for lists that open because the player just picked a
    // command (targets, party members, save slots): nothing before them is worth
    // waiting for.
    var openingSelections = [];
    var openingTimer = null;
    var OPENING_SETTLE_MS = 80;

    function announceSelection(sourceWindow, text, interruptOnOpen) {
        // Moving before the opening timer fires supersedes the initial entry.
        openingSelections = openingSelections.filter(function(s) { return s.window !== sourceWindow; });
        if (cursorIsMoving()) {
            speakSelection(sourceWindow, text, true);
            return;
        }
        openingSelections.push({
            window: sourceWindow, scene: SceneManager._scene, text: text, interrupt: interruptOnOpen
        });
        clearTimeout(openingTimer);
        openingTimer = setTimeout(function() {
            var settled = openingSelections;
            openingSelections = [];
            settled.forEach(function(s) {
                // leaving a scene can re-select an entry in a window about to go
                if (s.scene !== SceneManager._scene || SceneManager.isSceneChanging()) return;
                if (s.window.active) speakSelection(s.window, s.text, s.interrupt);
            });
        }, OPENING_SETTLE_MS);
    }

    // Public announce API so sibling accessibility plugins (e.g. TrapWarning)
    // can speak through the same path instead of writing to the DOM themselves.
    // interrupt=true cuts off current speech. tr(en, es) picks the wording that
    // matches the installed game data.
    window.ScreenReaderAccess = window.ScreenReaderAccess || {};
    window.ScreenReaderAccess.announce = function(message, interrupt) {
        setTextTo(message, interrupt);
    };
    window.ScreenReaderAccess.tr = tr;
    window.ScreenReaderAccess.playListBoundary = playListBoundary;
    window.ScreenReaderAccess.isMapPaused = function() { return _srMapPaused; };
    // Run move() as a cursor movement made by the player: what it selects is
    // announced at once, cutting off the previous entry.
    window.ScreenReaderAccess.asCursorMove = function(move) {
        cursorMoves++;
        try {
            move();
        } finally {
            cursorMoves--;
        }
    };

    // Gamepad access to the mod's own functions. The engine handles A, B, X, Y,
    // LB, RB, the d-pad and the left stick; these are the controls it leaves free.
    // Plugins register with ScreenReaderAccess.onGamepad(control, handler) next to
    // their keydown listener. handler(xHeld) runs once per press.
    var gamepadControls = {
        leftTrigger: function(pad) { return buttonValue(pad, 6); },
        rightTrigger: function(pad) { return buttonValue(pad, 7); },
        view: function(pad) { return buttonValue(pad, 8); },
        menu: function(pad) { return buttonValue(pad, 9); },
        leftStickPress: function(pad) { return buttonValue(pad, 10); },
        rightStickPress: function(pad) { return buttonValue(pad, 11); },
        rightStickLeft: function(pad) { return -stickAxis(pad, 2, 3); },
        rightStickRight: function(pad) { return stickAxis(pad, 2, 3); },
        rightStickUp: function(pad) { return -stickAxis(pad, 3, 2); },
        rightStickDown: function(pad) { return stickAxis(pad, 3, 2); }
    };
    var gamepadHandlers = {};
    var gamepadHeld = {};
    // Sticks and triggers are analog: release lower than press, so one that
    // hovers around the threshold does not fire repeatedly.
    var GAMEPAD_PRESS = 0.6;
    var GAMEPAD_RELEASE = 0.35;

    function buttonValue(pad, index) {
        var button = pad.buttons[index];
        return button ? button.value : 0;
    }

    // A diagonal push counts only for the axis it leans to.
    function stickAxis(pad, axis, otherAxis) {
        var value = pad.axes[axis] || 0;
        return Math.abs(value) > Math.abs(pad.axes[otherAxis] || 0) ? value : 0;
    }

    function updateGamepadControls(pad) {
        // Other devices (some Bluetooth audio adapters...) also show up as
        // gamepads; only this mapping guarantees which button is which.
        if (pad.mapping !== 'standard') return;
        var held = gamepadHeld[pad.index] = gamepadHeld[pad.index] || {};
        Object.keys(gamepadControls).forEach(function(control) {
            var value = gamepadControls[control](pad);
            var wasHeld = !!held[control];
            held[control] = value > (wasHeld ? GAMEPAD_RELEASE : GAMEPAD_PRESS);
            if (!held[control] || wasHeld) return;
            // a gamepad is also read while another window is in use
            if (!gamepadHandlers[control] || !document.hasFocus()) return;
            var xHeld = buttonValue(pad, 2) > 0.5;
            logSpeech('gamepad ' + control + (xHeld ? ' + X' : ''));
            // the engine may be halfway through updating a window: run afterwards,
            // as a key press would
            setTimeout(function() { gamepadHandlers[control](xHeld); }, 0);
        });
    }

    var _Input_updateGamepadState = Input._updateGamepadState;
    Input._updateGamepadState = function(gamepad) {
        _Input_updateGamepadState.call(this, gamepad);
        updateGamepadControls(gamepad);
    };

    window.ScreenReaderAccess.onGamepad = function(control, handler) {
        gamepadHandlers[control] = handler;
    };

    // attempted core engine overrides

    // an object containing the original functions
    // used in the override functions to call the underlying code
    var overrides = {
        Game_Picture_show: Game_Picture.prototype.show,
        Window_Message_startMessage: Window_Message.prototype.startMessage,
        Window_ScrollText_startMessage: Window_ScrollText.prototype.startMessage,
        Window_MapName_open: Window_MapName.prototype.open,
        Window_Command_select: Window_Command.prototype.select,
        Window_SkillList_select: Window_SkillList.prototype.select,
        Window_Options_select: Window_Options.prototype.select,
        Window_BattleLog_addText: Window_BattleLog.prototype.addText,
        Window_BattleActor_select: Window_BattleActor.prototype.select,
        Window_BattleEnemy_select: Window_BattleEnemy.prototype.select,
        Window_MenuStatus_select: Window_MenuStatus.prototype.select,
        Window_ItemList_select: Window_ItemList.prototype.select,
        Window_EquipSlot_select: Window_EquipSlot.prototype.select,
        Window_EquipItem_select: Window_EquipItem.prototype.select,
        Window_ShopBuy_select: Window_ShopBuy.prototype.select,
        Window_ShopBuy_select: Window_ShopBuy.prototype.select,
        Window_ShopNumber_changeNumber: Window_ShopNumber.prototype.changeNumber,
        Window_SavefileList_select: Window_SavefileList.prototype.select,
        Window_OptionsCategory_select: typeof Window_OptionsCategory !== 'undefined' ? Window_OptionsCategory.prototype.select : null,
        Window_BattleLog_displayHpDamage: Window_BattleLog.prototype.displayHpDamage,
        Window_BattleLog_displayMpDamage: Window_BattleLog.prototype.displayMpDamage,
        Window_BattleLog_displayTpDamage: Window_BattleLog.prototype.displayTpDamage,
        Window_BattleLog_displayCurrentState: Window_BattleLog.prototype.displayCurrentState,
        Window_BattleLog_displayAddedStates: Window_BattleLog.prototype.displayAddedStates,
        Window_BattleLog_displayRemovedStates: Window_BattleLog.prototype.displayRemovedStates,
        Window_BattleLog_displayAction: Window_BattleLog.prototype.displayAction,
        Window_BattleLog_displayCritical: Window_BattleLog.prototype.displayCritical,
        Window_BattleLog_displayMiss: Window_BattleLog.prototype.displayMiss,
        Window_BattleLog_displayEvasion: Window_BattleLog.prototype.displayEvasion,
        Window_BattleLog_displayFailure: Window_BattleLog.prototype.displayFailure,
        Window_Message_updateInput: Window_Message.prototype.updateInput,
        Window_ChoiceList_callOkHandler: Window_ChoiceList.prototype.callOkHandler,
        Scene_Save_onSaveSuccess: Scene_Save.prototype.onSaveSuccess,
        Scene_Save_onSaveFailure: Scene_Save.prototype.onSaveFailure,
        Window_NameInput_select: Window_NameInput.prototype.select,
        Window_NameInput_processCursorMove: Window_NameInput.prototype.processCursorMove,
        Window_NameInput_refresh: Window_NameInput.prototype.refresh,
        Window_NameEdit_initialize: Window_NameEdit.prototype.initialize,
        Window_NameEdit_add: Window_NameEdit.prototype.add,
        Window_NameEdit_back: Window_NameEdit.prototype.back,
        Scene_Map_updateMain: Scene_Map.prototype.updateMain,
        Scene_Map_onMapLoaded: Scene_Map.prototype.onMapLoaded,
        DataManager_loadGame: DataManager.loadGame,
        Game_Interpreter_command126: Game_Interpreter.prototype.command126,
        Game_Interpreter_command127: Game_Interpreter.prototype.command127,
        Game_Interpreter_command128: Game_Interpreter.prototype.command128
    };

    Game_Picture.prototype.show = function(name, origin, x, y, scaleX, scaleY, opacity, blendMode) {
        overrides.Game_Picture_show.call(this, name, origin, x, y, scaleX, scaleY, opacity, blendMode);
        var descriptions = isSpanishTranslation() ? characterSelectDescriptionsEs : characterSelectDescriptionsEn;
        if (descriptions.hasOwnProperty(name)) {
            // interrupt: moving the cursor across classes should jump straight to the
            // newly focused one instead of waiting for the previous description
            setTextTo(descriptions[name], true);
        }
    }

    // When the player moves a dialogue on, the next page cuts off the one they left
    // behind. Pages that follow on their own, or after something else was said
    // (an item received...), wait their turn. Watching the message window rather
    // than keys makes this work the same for keyboard, gamepad and mouse.
    var playerAdvancedAt = 0;
    var ADVANCE_WINDOW_MS = 500;

    function playerJustAdvanced() {
        return Date.now() - playerAdvancedAt < ADVANCE_WINDOW_MS;
    }

    Window_Message.prototype.updateInput = function() {
        var wasPaused = this.pause;
        var result = overrides.Window_Message_updateInput.call(this);
        if (wasPaused && !this.pause) playerAdvancedAt = Date.now();
        return result;
    };

    Window_ChoiceList.prototype.callOkHandler = function() {
        playerAdvancedAt = Date.now();
        overrides.Window_ChoiceList_callOkHandler.call(this);
    };

    Window_Message.prototype.startMessage = function() {
        overrides.Window_Message_startMessage.call(this);
        var allText = $gameMessage.allText();
        var output = this.convertEscapeCharacters(allText);
        // in Yanfly message windows, name is separate
        if (typeof Yanfly !== 'undefined' && Yanfly && typeof Yanfly.nameWindow !== 'undefined' && Yanfly.nameWindow && 
                typeof this.hasDifferentNameBoxText !== 'undefined' && this.hasDifferentNameBoxText()) {
            // the _text indicates that it should be private/internal, however, there's no public field for the text, so we'll take it
            var name = sanitizeNameBoxText(Yanfly.nameWindow._text);
            output = `${name}: ${output}`;
        } else if ($gameMessage.faceName()) {
            var actorWithFace = $dataActors.find(function(a) { return a != null && a.faceName == $gameMessage.faceName() });
            var faceText = (actorWithFace) ? actorWithFace.name : $gameMessage.faceName();
            output = `${faceText}: ${output}`;
        }

        setTextTo(output, playerJustAdvanced());
    }

    Window_ScrollText.prototype.startMessage = function() {
        overrides.Window_ScrollText_startMessage.call(this);
        var allText = $gameMessage.allText();
        var output = this.convertEscapeCharacters(allText);
        setTextTo(output);
    }

    // Resolve the spoken name of the current area. Prefer the map's editor
    // displayName (123 of 169 F&H maps set a clean, player-facing one like
    // "Level 1 - Entrance"). For the ~46 maps that leave it blank, fall back to
    // the internal MapInfos name (grand_library, The_Void...) cleaned up, but
    // reject obvious placeholders that would read as noise (MAP064, A_set,
    // ---center_square). Returns '' when there is nothing worth announcing.
    function mapAreaName() {
        var display = $gameMap.displayName();
        if (display) return display;
        var info = (typeof $dataMapInfos !== 'undefined' && $dataMapInfos) ? $dataMapInfos[$gameMap.mapId()] : null;
        var internal = info && info.name ? info.name : '';
        if (!internal) return '';
        // placeholder filters: bare "MAP123", tileset stubs "A_set", divider "---foo"
        if (/^map\d+$/i.test(internal)) return '';
        if (/_set$/i.test(internal)) return '';
        if (/^-+/.test(internal)) return '';
        var clean = internal.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
        if (!clean) return '';
        return clean.charAt(0).toUpperCase() + clean.slice(1);
    }

    Window_MapName.prototype.open = function() {
        overrides.Window_MapName_open.call(this);
        var name = mapAreaName();
        if (name) {
            setTextTo(name);
        }
    }

    // The map-name window only opens on a transfer, so loading a save (Continue)
    // would never announce the area you resume in until you next changed maps.
    // Flag the load here and let the next Scene_Map fresh-load speak the name.
    DataManager.loadGame = function(savefileId) {
        var result = overrides.DataManager_loadGame.call(this, savefileId);
        if (result) pendingAreaAnnounceOnLoad = true;
        return result;
    };

    Scene_Map.prototype.onMapLoaded = function() {
        overrides.Scene_Map_onMapLoaded.call(this);
        // Only on a genuine load (not a transfer, where Window_MapName.open
        // already speaks, and not a menu/battle return, which never sets the
        // flag). Consume the flag unconditionally so it can't leak forward.
        if (pendingAreaAnnounceOnLoad) {
            pendingAreaAnnounceOnLoad = false;
            if (!this._transfer) {
                var name = mapAreaName();
                if (name) setTextTo(name);
            }
        }
    };

    // F&H uses abbreviated command names in System.json to save screen space.
    // Expand the known short forms so the screen reader reads the full word. The
    // Spanish translation keeps the same abbreviations.
    var commandNameExpansions = {
        'Q':  { en: 'Quit', es: 'Salir' },
        'Sk': { en: 'Skills', es: 'Habilidades' },
        'Eq': { en: 'Equipment', es: 'Equipo' },
        'St': { en: 'Status', es: 'Estado' }
    };

    // DreamX_ChoiceHelp attaches a per-choice explanation (ChoiceMessage /
    // ChoiceHelp comments) that it draws into a separate help/message window the
    // screen reader never sees — e.g. the difficulty-select screen, where each
    // mode ("Fear & Hunger", "Terror & Starvation"…) has a paragraph explaining
    // it. Surface that text so the description is announced with the choice, not
    // just the bare name. Prefer the ChoiceMessage (the real description) and
    // fall back to the ChoiceHelp; ignore the shared prompt otherwise repeated.
    function choiceHelpTextFor(win) {
        if (typeof Window_ChoiceList === 'undefined' || !(win instanceof Window_ChoiceList)) {
            return "";
        }
        if (typeof $gameMessage === 'undefined' || !$gameMessage) {
            return "";
        }
        var idx = win.index();
        var messages = $gameMessage._choiceMessages;
        var helps = $gameMessage._choiceHelps;
        var text = (messages && messages[idx]) || (helps && helps[idx]) || "";
        return text ? win.convertEscapeCharacters(text) : "";
    }

    Window_Command.prototype.select = function(index) {
        overrides.Window_Command_select.call(this, index);
        var command = this.currentData();
        if (command) {
            // Window_ChoiceList entries can contain \N[n] (actor name) and other
            // escape codes, which render correctly on screen via drawTextEx but
            // would otherwise reach the screen reader as literal "\N[4]" text.
            var rawName = this.convertEscapeCharacters(command.name);
            var expansion = commandNameExpansions.hasOwnProperty(rawName) ? commandNameExpansions[rawName] : null;
            var name = expansion ? tr(expansion.en, expansion.es) : rawName;
            var help = choiceHelpTextFor(this);
            announceSelection(this, help ? name + ". " + help : name);
        }
    }

    Window_SkillList.prototype.select = function(index) {
        overrides.Window_SkillList_select.call(this, index);
        var item = this.item();
        if (item) {
            if (item.description) {
                var description = replaceIconsWithNames(item.description);
                announceSelection(this, item.name + ": " + description);
            } else {
                announceSelection(this, item.name);
            }
        }
    }

    // YEP_OptionsCore stores each option's help text (the line shown in the help
    // window at the top of the menu) as a JSON-stringified HelpDesc inside
    // this._symbolData[symbol]. The help window is drawn straight to a bitmap, so a
    // screen reader never sees it; pull the description out here and read it after
    // the option name and value. No-op in vanilla games (no _symbolData).
    function getOptionHelpDesc(optionsWindow) {
        if (!optionsWindow._symbolData) {
            return "";
        }
        var symbol = optionsWindow.commandSymbol(optionsWindow.index());
        var data = symbol ? optionsWindow._symbolData[symbol] : null;
        if (data && data.HelpDesc) {
            try {
                return JSON.parse(data.HelpDesc);
            } catch (e) {
                return "";
            }
        }
        return "";
    }

    Window_Options.prototype.select = function(index) {
        overrides.Window_Options_select.call(this, index);
        var command = this.currentData();
        if (command) {
            var optionText = `${this.commandName(index)}: ${this.statusText(index)}`;
            var helpDesc = getOptionHelpDesc(this);
            if (helpDesc) {
                optionText += ". " + helpDesc;
            }
            // interrupt so arrowing quickly through options jumps straight to the
            // focused one instead of queueing each name + description
            announceSelection(this, optionText, true);
        }
    }

    // Main menu actor list (Window_MenuStatus). Selecting an actor — when choosing
    // a target for Skill / Equip / Status etc. — is pure cursor movement over face
    // images and drawn stats, nothing a screen reader can read. GALV_BustMenu's
    // cursorUp/cursorDown call this.select(), so hooking select announces whichever
    // actor the cursor lands on: name, level, class, HP/MP and any active states,
    // mirroring drawActorSimpleStatus.
    // Fear & Hunger repurposes each actor's EXP as their Hunger meter: the per-class
    // HUNGER_* common events mirror `actor.EXP` into game variables and trigger the
    // starvation states off it, and GALV_BustMenu draws the EXP gauge relabeled
    // "Hunger" (its `Exp Text` param) above the HP/MP bars. The number the panel shows
    // is `actor.nextRequiredExp()` (exp left inside the level band, e.g. 157 - currentExp
    // for a level-2 Dark Priest), and the gauge fill is that over the band width. Mirror
    // the exact value so the screen reader announces the same "Hunger N" the sighted
    // panel shows. Gated on the bust menu being present; at max level GALV prints its
    // (empty) Max Exp Text instead of a number, so skip it then.
    function describeHunger(actor) {
        if (typeof Galv === "undefined" || !Galv.BM || !Galv.BM.xpText) return null;
        if (actor.isMaxLevel()) return null;
        var label = tr(Galv.BM.xpLabel || "Hunger", "Hambre");
        return label + " " + actor.nextRequiredExp();
    }

    function describeActorStatus(actor) {
        var parts = [actor.name()];
        parts.push(tr("Level ", "Nivel ") + actor.level);
        if (actor.currentClass()) {
            parts.push(actor.currentClass().name);
        }
        var hunger = describeHunger(actor);
        if (hunger) {
            parts.push(hunger);
        }
        parts.push(TextManager.hp + " " + actor.hp + tr(" of ", " de ") + actor.mhp);
        parts.push(TextManager.mp + " " + actor.mp + tr(" of ", " de ") + actor.mmp);
        var states = actor.states();
        if (states && states.length > 0) {
            var stateNames = states
                .map(function(state) { return state.name; })
                .filter(function(name) { return name; });
            if (stateNames.length > 0) {
                parts.push(tr("States: ", "Estados: ") + stateNames.join(", "));
            }
        }
        return parts.join(". ");
    }

    // A coin toss shows its result only as an animation: the coin lands on heads
    // or tails. Say it as it lands; with a lucky coin there are two.
    var coinInTheAir = false;
    function watchCoin(animationId) {
        var animation = $dataAnimations[animationId];
        var sides = animation && /^Coin Flip_(Heads|Tails)(?:_(Heads|Tails))?$/i.exec(animation.name);
        // in battle every enemy gets the same animation
        if (!sides || coinInTheAir) return;
        coinInTheAir = true;
        var rate = (window.Yanfly && Yanfly.Param && Yanfly.Param.AnimationRate) || 4;
        setTimeout(function() {
            coinInTheAir = false;
            setTextTo(sides.slice(1).filter(Boolean).map(function(side) {
                return /heads/i.test(side) ? tr("Heads", "Cara") : tr("Tails", "Cruz");
            }).join(", "));
        }, Math.max(0, animation.frames.length * rate * 1000 / 60 - 200));
    }

    var _Game_CharacterBase_requestAnimation = Game_CharacterBase.prototype.requestAnimation;
    Game_CharacterBase.prototype.requestAnimation = function(animationId) {
        _Game_CharacterBase_requestAnimation.call(this, animationId);
        watchCoin(animationId);
    };

    var _Game_Battler_startAnimation = Game_Battler.prototype.startAnimation;
    Game_Battler.prototype.startAnimation = function(animationId) {
        _Game_Battler_startAnimation.apply(this, arguments);
        watchCoin(animationId);
    };

    // The 6 battle params shown in the equip / status panels (params 2..7 =
    // Attack, Defense, M.Attack, M.Defense, Agility, Luck). Those panels are
    // draw-only and never receive focus, so they're read on demand via Tab.
    function describeActorParams(actor) {
        var parts = [];
        for (var p = 2; p <= 7; p++) {
            parts.push($dataSystem.terms.params[p] + " " + actor.param(p));
        }
        return parts.join(". ");
    }

    // Compact party readout for on-demand reading during battle (Tab). The battle
    // status window (Window_BattleStatus) is draw-only and never receives focus,
    // so the only way to hear the whole party's HP/MP/states without spamming on
    // every redraw is to read it on a key, the same way Tab reads the equip panel.
    // Drops level/class/hunger (menu-only context) and keeps the combat-relevant
    // HP, MP and active states for each living battle member.
    function describePartyBattleStatus() {
        var members = $gameParty.battleMembers();
        if (!members || members.length === 0) return tr("No party members.", "No hay nadie en el grupo.");
        return members.map(function(actor) {
            var parts = [actor.name()];
            parts.push(TextManager.hp + " " + actor.hp + tr(" of ", " de ") + actor.mhp);
            parts.push(TextManager.mp + " " + actor.mp + tr(" of ", " de ") + actor.mmp);
            return parts.join(", ") + describeBattlerStates(actor);
        }).join(". ");
    }

    // The same on the map, plus hunger: bleeding or starving goes on while walking
    // and nothing on the map screen says so.
    function describePartyMapStatus() {
        var members = $gameParty.battleMembers();
        if (members.length === 0) return tr("No party members.", "No hay nadie en el grupo.");
        return members.map(function(actor) {
            return [
                actor.name(),
                TextManager.hp + " " + actor.hp + tr(" of ", " de ") + actor.mhp,
                TextManager.mp + " " + actor.mp + tr(" of ", " de ") + actor.mmp,
                describeHunger(actor)
            ].filter(Boolean).join(", ") + describeBattlerStates(actor);
        }).join(". ");
    }

    // Compact enemy readout, the mirror of describePartyBattleStatus for the
    // enemy side (read on demand with Shift+Tab). F&H is front-view: enemies are
    // just sprites with no persistent status panel (OctoBattle's Weakness Display
    // is off and there's no HP-gauge plugin), so the only on-screen enemy info is
    // the target-selection list (Window_BattleEnemy, read on select). The data is
    // still exposed via $gameTroop, so we surface every living enemy's HP and
    // states. Uses enemy.name(), which YEP makes unique per duplicate ("bat A",
    // "bat B"); F&H splits each foe into separately-targetable body parts, each its
    // own member, so this reads e.g. "head: 20 of 20. torso: 35 of 35".
    function describeEnemiesBattleStatus() {
        var members = $gameTroop.aliveMembers();
        if (!members || members.length === 0) return tr("No enemies.", "No hay enemigos.");
        return members.map(function(enemy) {
            return enemy.name() + ": " + enemy.hp + tr(" of ", " de ") + enemy.mhp + describeBattlerStates(enemy);
        }).join(". ");
    }

    Window_MenuStatus.prototype.select = function(index) {
        overrides.Window_MenuStatus_select.call(this, index);
        var actor = $gameParty.members()[this.index()];
        if (actor) {
            // interrupt so arrowing across actors jumps straight to the focused one
            announceSelection(this, describeActorStatus(actor), true);
        }
    };

    Window_BattleLog.prototype.addText = function(text) {
        overrides.Window_BattleLog_addText.call(this, text);
        // Yanfly's "simple" action line (BEC, Show Action Text off) pushes the
        // item name tagged <SIMPLE> but drops the actor; our displayAction hook
        // re-announces it with the actor prefixed, so skip the bare line here to
        // avoid speaking the skill name twice.
        if (text && text.indexOf("<SIMPLE>") === 0) return;
        setTextTo(text);
    }

    // Current states on a battler (poison, a severed/disabled limb, etc.), as a
    // trailing clause for the target-select readouts. F&H's enemies are split
    // into separately targetable body parts, so this is often the only extra
    // info on a part beyond its HP.
    function describeBattlerStates(battler) {
        var names = battler.states()
            .filter(function(s) { return s && s.name; })
            .map(function(s) { return s.name; });
        return names.length ? ". " + names.join(", ") : "";
    }

    Window_BattleActor.prototype.select = function(index) {
        overrides.Window_BattleActor_select.call(this, index);
        var actor = this.actor();
        if (actor) {
            // interrupt so arrowing across targets jumps straight to the focused
            // one instead of queueing every target arrowed past (1.6 made the
            // polite region a FIFO queue; without interrupt, holding the cursor
            // key across body parts in battle reads each one in order instead of
            // the one currently under the cursor).
            announceSelection(this, `${actor.name()}: ${actor.hp} / ${actor.mhp}${describeBattlerStates(actor)}`, true);
        }
    }

    Window_BattleEnemy.prototype.select = function(index) {
        overrides.Window_BattleEnemy_select.call(this, index);
        var enemy = this.enemy();
        if (enemy) {
            // interrupt: same reasoning as Window_BattleActor.select above.
            announceSelection(this, `${enemy.name()}: ${enemy.hp} / ${enemy.mhp}${describeBattlerStates(enemy)}`, true);
        }
    }

    // Victory loot (4.8). F&H awards no standard rewards: every enemy has exp 0,
    // gold 0 and no drop items, so the vanilla displayExp/Gold/DropItems sequence
    // adds nothing and "X was victorious!" (read via the Window_Message hook) is
    // the whole default victory output. Battle loot is instead handed out by troop
    // battle events via the "Change Items / Weapons / Armors" event commands
    // (codes 126/127/128) — which are silent in vanilla, so a blind player never
    // hears what they picked up after a fight. Announce those gains, gated on
    // $gameParty.inBattle() so map chests (which carry their own Show Text) and
    // item use are untouched. We recompute operateValue after the original ran;
    // it reads the same params/variable so the value matches, and we only speak
    // increases (value > 0).
    function announceBattleItemGain(interpreter, dataArray) {
        if (!$gameParty.inBattle()) return;
        var params = interpreter._params;
        var item = dataArray[params[0]];
        if (!item || !item.name) return;
        var value = interpreter.operateValue(params[1], params[2], params[3]);
        if (value <= 0) return;
        setTextTo(tr("Received ", "Recibes ") + item.name + (value > 1 ? ", " + value : ""));
    }

    Game_Interpreter.prototype.command126 = function() {
        var result = overrides.Game_Interpreter_command126.call(this);
        announceBattleItemGain(this, $dataItems);
        return result;
    };

    Game_Interpreter.prototype.command127 = function() {
        var result = overrides.Game_Interpreter_command127.call(this);
        announceBattleItemGain(this, $dataWeapons);
        return result;
    };

    Game_Interpreter.prototype.command128 = function() {
        var result = overrides.Game_Interpreter_command128.call(this);
        announceBattleItemGain(this, $dataArmors);
        return result;
    };

    Window_ItemList.prototype.select = function(index) {
        overrides.Window_ItemList_select.call(this, index);
        var item = this.item();

        if (item) {
            var output = `${item.name} 
                ${this.needsNumber() ? ": " + $gameParty.numItems(item) : ""}. 
                ${item.description ? replaceIconsWithNames(item.description) : ""}`;
            announceSelection(this, output);
        }
    }

    // Equip screen slot list (Weapon / Shield / Head / Body / Accessory). It extends
    // Window_Selectable, so the generic Window_Command hook doesn't reach it. Announce
    // the slot name plus whatever is currently equipped there.
    Window_EquipSlot.prototype.select = function(index) {
        overrides.Window_EquipSlot_select.call(this, index);
        if (this._actor && this.index() >= 0) {
            var equipped = this._actor.equips()[this.index()];
            var output = this.slotName(this.index()) + ": " + (equipped ? equipped.name : tr("empty", "vacío"));
            if (equipped && equipped.description) {
                output += ". " + replaceIconsWithNames(equipped.description);
            }
            announceSelection(this, output);
        }
    }

    // Equip item list. Window_EquipItem inherits select from Window_ItemList, but the
    // generic hook only reads the name; on the equip screen the actionable info is how
    // the item changes the actor's stats (the Window_EquipStatus panel is draw-only).
    // Replicate the engine's temp-actor diff (see Window_EquipItem.updateHelp) and read
    // the name plus any params that change. params 2..7 = Attack..Luck.
    Window_EquipItem.prototype.select = function(index) {
        overrides.Window_EquipItem_select.call(this, index);
        if (!this._data || this.index() < 0) {
            return;
        }
        var item = this.item();
        if (!item) {
            // the list includes a null "remove equipment" row
            announceSelection(this, tr("Remove equipment", "Quitar equipo"));
            return;
        }
        var parts = [item.name];
        if (item.description) {
            parts.push(replaceIconsWithNames(item.description));
        }
        if (this._actor && typeof JsonEx !== 'undefined') {
            var tempActor = JsonEx.makeDeepCopy(this._actor);
            tempActor.forceChangeEquip(this._slotId, item);
            for (var p = 2; p <= 7; p++) {
                var oldVal = this._actor.param(p);
                var newVal = tempActor.param(p);
                if (oldVal !== newVal) {
                    parts.push($dataSystem.terms.params[p] + " " + oldVal + tr(" to ", " a ") + newVal);
                }
            }
        }
        announceSelection(this, parts.join(". "));
    }

    // Optimize / Clear stay on the command window and only play a sound, so to a
    // screen-reader user they seem to do nothing. Announce the action plus the
    // resulting attributes to confirm the change took effect.
    var _origCommandOptimize = Scene_Equip.prototype.commandOptimize;
    Scene_Equip.prototype.commandOptimize = function() {
        _origCommandOptimize.call(this);
        var actor = this.actor();
        if (actor) {
            setTextTo(tr("Optimized. ", "Equipo optimizado. ") + describeActorParams(actor), true);
        }
    };

    var _origCommandClear = Scene_Equip.prototype.commandClear;
    Scene_Equip.prototype.commandClear = function() {
        _origCommandClear.call(this);
        var actor = this.actor();
        if (actor) {
            setTextTo(tr("Equipment cleared. ", "Equipo retirado. ") + describeActorParams(actor), true);
        }
    };

    Window_ShopBuy.prototype.select = function(index) {
        overrides.Window_ShopBuy_select.call(this, index);
        // seems to be a bug in the implementation of ShopBuy.item where it doesn't check for valid index
        var item = this._data && index >= 0 ? this.item() : null;

        if (item) {
            var output = `${item.name}, 
                ${this.price(item)} ${TextManager.currencyUnit}, 
                ${this.isCurrentItemEnabled() ? "" : tr("unavailable, ", "no disponible, ")}
                ${item.description ? replaceIconsWithNames(item.description) : ""}`;
            announceSelection(this, output);
        }
    }

    Window_ShopNumber.prototype.changeNumber = function(amount) {
        overrides.Window_ShopNumber_changeNumber.call(this, amount);
        var number = this.number();

        if (number >= 0) {
            var output = `${number}, 
                ${this._price * number} ${TextManager.currencyUnit}`;
            setTextTo(output, true);
        }
    }

    // YEP_OptionsCore category list (Window_OptionsCategory). Each category (All,
    // General, Audio…) has a HelpDesc stored in its ext data, shown in the help
    // window at the top of the screen — bitmap-only, silent for screen readers.
    // Hook select to append that description after the category name.
    if (typeof Window_OptionsCategory !== 'undefined' && overrides.Window_OptionsCategory_select) {
        Window_OptionsCategory.prototype.select = function(index) {
            overrides.Window_OptionsCategory_select.call(this, index);
            var name = this.currentData() ? this.currentData().name : null;
            if (!name) return;
            var helpDesc = "";
            var ext = this.currentExt ? this.currentExt() : null;
            if (ext && ext.HelpDesc) {
                try { helpDesc = JSON.parse(ext.HelpDesc); } catch(e) {}
            }
            announceSelection(this, helpDesc ? name + ". " + helpDesc : name, true);
        };
    }

    // Save / load screen (Scene_File). Fear & Hunger's AltSaveScreen builds the slot
    // list with Window_SavefileList, which inherits select from Window_Selectable and
    // draws its contents (file id, title, party faces, playtime) straight to the
    // bitmap — nothing a screen reader can read. Hooking select announces whichever
    // slot the cursor lands on, mirroring Window_SavefileStatus.drawContents.
    function describeSavefile(id) {
        var parts = [tr("File ", "Archivo ") + id];
        var info = DataManager.loadSavefileInfo(id);
        if (info) {
            if (info.title) {
                parts.push(info.title);
            }
            if (info.playtime) {
                parts.push(tr("Play time ", "Tiempo de juego ") + info.playtime);
            }
        } else {
            parts.push(tr("Empty", "Vacío"));
        }
        return parts.join(". ");
    }

    Window_SavefileList.prototype.select = function(index) {
        overrides.Window_SavefileList_select.call(this, index);
        if (index >= 0) {
            // interrupt so arrowing quickly through slots jumps straight to the
            // focused one instead of queueing each description
            announceSelection(this, describeSavefile(index + 1), true);
        }
    };

    // The game confirms a save with a sound alone.
    Scene_Save.prototype.onSaveSuccess = function() {
        setTextTo(tr("Game saved in file ", "Partida guardada en el archivo ") + this.savefileId() + ".", true);
        overrides.Scene_Save_onSaveSuccess.call(this);
    };

    Scene_Save.prototype.onSaveFailure = function() {
        setTextTo(tr("The game could not be saved.", "No se pudo guardar la partida."), true);
        overrides.Scene_Save_onSaveFailure.call(this);
    };

    // Name-entry screen (Scene_Name). Two windows cooperate, neither emits Window
    // text a screen reader can read: Window_NameInput is the character grid the
    // cursor moves over, Window_NameEdit holds the name being assembled.

    // Describe whatever the Window_NameInput cursor is currently sitting on: the
    // "Page" (case-toggle) button, the "OK" confirm button, or a literal character.
    function describeNameInputChar(inputWindow) {
        if (inputWindow.isPageChange && inputWindow.isPageChange()) {
            return tr("Page", "Página");
        }
        if (inputWindow.isOk && inputWindow.isOk()) {
            return "OK";
        }
        // Read the table directly rather than calling character(): the engine's
        // character() throws (Cannot read property '-1' of undefined) when select
        // fires with _index === -1, or before the page row exists.
        var table = (typeof inputWindow.table === 'function') ? inputWindow.table() : null;
        var page = inputWindow._page;
        var index = inputWindow._index;
        if (!table || index == null || index < 0 || !table[page]) {
            return "";
        }
        var ch = table[page][index];
        if (ch === ' ') {
            return tr("space", "espacio");
        }
        return ch; // may be '' / undefined for blank cells; caller guards
    }

    Window_NameInput.prototype.select = function(index) {
        overrides.Window_NameInput_select.call(this, index);
        var text = describeNameInputChar(this);
        if (text) {
            // queued as the screen opens, so the current name is heard first
            announceSelection(this, text);
        }
    };

    // Window_NameInput overrides cursorUp/Down/Left/Right to move _index directly
    // without calling select(), so the select hook above never fires during arrow
    // navigation. processCursorMove runs every frame and is where the engine itself
    // detects a moved cursor, so we announce the newly focused cell (character, or
    // the "Page" / "OK" buttons) here whenever the index actually changes.
    Window_NameInput.prototype.processCursorMove = function() {
        var lastIndex = this._index;
        overrides.Window_NameInput_processCursorMove.call(this);
        if (this._index !== lastIndex) {
            var text = describeNameInputChar(this);
            if (text) {
                setTextTo(text, true);
            }
        }
    };

    Window_NameInput.prototype.refresh = function() {
        overrides.Window_NameInput_refresh.call(this);
        // refresh fires once during initialize (skip it; the edit window announces
        // the opening name) and again on each Page/case toggle, where the cursor
        // stays put but the character underneath it changes and must be re-read.
        if (this._srRefreshReady) {
            // refresh here means a Page toggle happened: the cursor stayed put but
            // the whole character set under it changed, so call out the new page
            // (e.g. the accented-letters page) before reading the focused character.
            var text = describeNameInputChar(this);
            var table = (typeof this.table === 'function') ? this.table() : null;
            var pageInfo = (table && table.length > 1)
                ? tr("Page ", "Página ") + (this._page + 1) + tr(" of ", " de ") + table.length + ". "
                : "";
            if (text) {
                setTextTo(pageInfo + text, true);
            }
        }
        this._srRefreshReady = true;
    };

    Window_NameEdit.prototype.initialize = function(actor, maxLength) {
        overrides.Window_NameEdit_initialize.call(this, actor, maxLength);
        if (this._name) {
            setTextTo(tr("Enter name. Current name: ", "Escribe un nombre. Nombre actual: ") + this._name);
        } else {
            setTextTo(tr("Enter name.", "Escribe un nombre."));
        }
    };

    Window_NameEdit.prototype.add = function(ch) {
        var added = overrides.Window_NameEdit_add.call(this, ch);
        if (added) {
            setTextTo(this._name, true);
        } else {
            setTextTo(tr("Name is full.", "El nombre está completo."), true);
        }
        return added;
    };

    Window_NameEdit.prototype.back = function() {
        var removed = overrides.Window_NameEdit_back.call(this);
        if (removed) {
            setTextTo(tr("Deleted. ", "Borrado. ") + (this._name ? this._name : tr("Name is empty.", "El nombre está vacío.")), true);
        }
        return removed;
    };

    // Exploration pause (P key). Blind players need time to scan the environment
    // with the interactables menu and decide where to go; sighted players get that
    // time "for free" by seeing the whole screen. P freezes enemies (events) and the
    // encounter counter while leaving the screen reader and the interactables menu
    // fully usable. The pause is blocked during running events so it cannot interrupt
    // cutscenes or dialogue.
    Scene_Map.prototype.updateMain = function() {
        if (_srMapPaused) {
            return;
        }
        overrides.Scene_Map_updateMain.call(this);
    };

    if (typeof Yanfly !== 'undefined' && typeof Imported !== 'undefined' && Imported) {
        // Yanfly overrides

        if (Imported.YEP_BattleEngineCore) {
            // Yanfly's BattleEngineCore allows people to turn off the BattleLog text changes that explain what's happened in a battle
            // which is great visually (I think), but we need that info, so we'll re-implement it here, but only output it to screen readers (if set)
            //
            // Yanfly stores these "Show X Text" params as the *strings* "true" /
            // "false" and reads them with eval() (see YEP_BattleEngineCore). A bare
            // `!Yanfly.Param.BECShowHpText` is therefore always false ("false" is a
            // truthy non-empty string), so these re-emit hooks never installed in
            // F&H (which turns every battle-log text off) — i.e. damage was silent.
            // becShowsText() evaluates the flag the same way Yanfly does.
            function becShowsText(param) {
                return /^\s*true\s*$/i.test(String(param));
            }

            if (!becShowsText(Yanfly.Param.BECShowHpText)) {
                // hp text suppressed
                Window_BattleLog.prototype.displayHpDamage = function (target) {
                    overrides.Window_BattleLog_displayHpDamage.call(this, target);
                    if (target.result().hpAffected) {
                        setTextTo(withSpokenMessages(this.makeHpDamageText.bind(this, target)));
                    }
                }
            }

            if (!becShowsText(Yanfly.Param.BECShowMpText)) {
                // mp text suppressed
                Window_BattleLog.prototype.displayMpDamage = function (target) {
                    overrides.Window_BattleLog_displayMpDamage.call(this, target);
                    if (target.isAlive() && target.result().mpDamage !== 0) {
                        setTextTo(withSpokenMessages(this.makeMpDamageText.bind(this, target)));
                    }
                }
            }

            if (!becShowsText(Yanfly.Param.BECShowTpText)) {
                // tp text suppressed
                Window_BattleLog.prototype.displayTpDamage = function (target) {
                    overrides.Window_BattleLog_displayTpDamage.call(this, target);
                    if (target.isAlive() && target.result().tpDamage !== 0) {
                        setTextTo(withSpokenMessages(this.makeTpDamageText.bind(this, target)));
                    }
                }
            }

            if (!becShowsText(Yanfly.Param.BECShowStateText)) {
                // state text suppressed
                Window_BattleLog.prototype.displayCurrentState = function (subject) {
                    overrides.Window_BattleLog_displayCurrentState.call(this, subject);
                    var stateText = subject.mostImportantStateText();
                    if (stateText) {
                        setTextTo(subject.name() + stateText);
                    }
                }

                Window_BattleLog.prototype.displayAddedStates = function (target) {
                    overrides.Window_BattleLog_displayAddedStates.call(this, target);
                    target.result().addedStateObjects().forEach(function (state) {
                        var stateMsg = target.isActor() ? state.message1 : state.message2;
                        if (stateMsg) {
                            setTextTo(target.name() + stateMsg);
                        }
                    }, this);
                }

                Window_BattleLog.prototype.displayRemovedStates = function (target) {
                    overrides.Window_BattleLog_displayRemovedStates.call(this, target);
                    target.result().removedStateObjects().forEach(function (state) {
                        if (state.message4) {
                            setTextTo(target.name() + state.message4);
                        }
                    }, this);
                }
            }

            // "Show Action Text" off: Yanfly's simple path announces only the item
            // name (tagged <SIMPLE>, which addText now skips) and drops the actor.
            // Re-announce it as "<actor>: <action>" so the user hears who acts and
            // with what. Item name covers both the basic attack and skills/items.
            if (!becShowsText(Yanfly.Param.BECFullActText)) {
                Window_BattleLog.prototype.displayAction = function (subject, item) {
                    overrides.Window_BattleLog_displayAction.call(this, subject, item);
                    if (subject && item) {
                        setTextTo(subject.name() + ": " + item.name);
                    }
                };
            }

            // Critical / miss / evasion / no-effect are all suppressed by F&H's
            // config too. These outcomes are decisive for a blind player (did I
            // land the hit? did it crit?), so re-emit each. The originals stashed
            // in `overrides` are Yanfly's guarded versions (they no-op when the
            // flag is off), so we call them for side effects then speak the result.
            if (!becShowsText(Yanfly.Param.BECShowCritText)) {
                Window_BattleLog.prototype.displayCritical = function (target) {
                    overrides.Window_BattleLog_displayCritical.call(this, target);
                    if (target.result().critical) {
                        setTextTo(target.isActor() ? TextManager.criticalToActor : TextManager.criticalToEnemy);
                    }
                };
            }

            if (!becShowsText(Yanfly.Param.BECShowMissText)) {
                Window_BattleLog.prototype.displayMiss = function (target) {
                    overrides.Window_BattleLog_displayMiss.call(this, target);
                    setTextTo(withSpokenMessages(function() {
                        var fmt = target.result().physical
                            ? (target.isActor() ? TextManager.actorNoHit : TextManager.enemyNoHit)
                            : TextManager.actionFailure;
                        return fmt.format(target.name());
                    }));
                };
            }

            if (!becShowsText(Yanfly.Param.BECShowEvaText)) {
                Window_BattleLog.prototype.displayEvasion = function (target) {
                    overrides.Window_BattleLog_displayEvasion.call(this, target);
                    setTextTo(withSpokenMessages(function() {
                        var fmt = target.result().physical ? TextManager.evasion : TextManager.magicEvasion;
                        return fmt.format(target.name());
                    }));
                };
            }

            if (!becShowsText(Yanfly.Param.BECShowFailText)) {
                Window_BattleLog.prototype.displayFailure = function (target) {
                    overrides.Window_BattleLog_displayFailure.call(this, target);
                    // Many enemy "skills" are pure narration ("The stinger is
                    // throbbing...") and always end up here. The game shows
                    // nothing, so only report it for the player's own actions.
                    var subject = BattleManager._subject;
                    if (subject && subject.isEnemy()) return;
                    if (target.result().isHit() && !target.result().success) {
                        setTextTo(withSpokenMessages(function() {
                            return TextManager.actionFailure.format(target.name());
                        }));
                    }
                };
            }
        }

        if (Imported.YEP_ItemSynthesis) {
            // Announce the synthesis stats panel (Collected Recipes, Crafted Items…)
            // when the scene opens. Window_SynthesisStatus extends Window_Base so it
            // has no select(); hook refresh() which fires once on scene creation.
            var _origSynthStatusRefresh = Window_SynthesisStatus.prototype.refresh;
            Window_SynthesisStatus.prototype.refresh = function() {
                _origSynthStatusRefresh.call(this);
                var parts = [];
                if (Yanfly.Param.ISColRecipes && Yanfly.Param.ISColRecipes.length > 0) {
                    parts.push(Yanfly.Param.ISColRecipes + ": " +
                        $gameSystem.totalRecipes() + tr(" of ", " de ") + Yanfly.IS.SynthesisRecipeCount);
                }
                if (Yanfly.Param.ISCraftedItems && Yanfly.Param.ISCraftedItems.length > 0) {
                    parts.push(Yanfly.Param.ISCraftedItems + ": " +
                        $gameSystem.synthedItems().length + tr(" of ", " de ") + Yanfly.IS.SynthesisItemTotal);
                }
                if (Yanfly.Param.ISCraftedWeapons && Yanfly.Param.ISCraftedWeapons.length > 0) {
                    parts.push(Yanfly.Param.ISCraftedWeapons + ": " +
                        $gameSystem.synthedWeapons().length + tr(" of ", " de ") + Yanfly.IS.SynthesisWeaponTotal);
                }
                if (Yanfly.Param.ISCraftedArmors && Yanfly.Param.ISCraftedArmors.length > 0) {
                    parts.push(Yanfly.Param.ISCraftedArmors + ": " +
                        $gameSystem.synthedArmors().length + tr(" of ", " de ") + Yanfly.IS.SynthesisArmorTotal);
                }
                if (parts.length > 0) {
                    setTextTo(parts.join(". "));
                }
            };

            // Announce each recipe as the player navigates the synthesis item list.
            // Window_SynthesisList extends Window_Selectable (not Window_Command) so
            // the generic Window_Command hook doesn't reach it.
            var _origSynthListSelect = Window_SynthesisList.prototype.select;
            Window_SynthesisList.prototype.select = function(index) {
                _origSynthListSelect.call(this, index);
                // Guard: select can fire during scene setup before makeItemList()
                // has populated _data, and with index -1, which would otherwise blow
                // up in item() (this._data[-1] on an undefined _data).
                var item = (this._data && this.index() >= 0) ? this.item() : null;
                if (item) {
                    var text = item.name;
                    if (item.description) {
                        text += ": " + replaceIconsWithNames(item.description);
                    }
                    if (!this.isCurrentItemEnabled()) {
                        text += tr(". Cannot craft yet.", ". Aún no se puede fabricar.");
                    }
                    announceSelection(this, text);
                }
            };
        }

        if (Imported.YEP_GabWindow) {
            var originalDrawText = Window_Gab.prototype.drawGabText;
            // Returning from a menu or battle shows the message that was still on
            // screen again; it has been spoken already.
            var restoredGab = null;
            var originalRestoreGabs = Window_Gab.prototype.restoreGabs;
            Window_Gab.prototype.restoreGabs = function() {
                var shown = this._battle ? $gameTemp._currentBattleGab : $gameTemp._currentMapGab;
                restoredGab = shown && shown.length > 0 ? shown : null;
                originalRestoreGabs.call(this);
            };
            Window_Gab.prototype.drawGabText = function () {
                originalDrawText.call(this);
                if (restoredGab && this._currentGab === restoredGab) {
                    restoredGab = null;
                    return;
                }
                if (this._text && this._text.length > 0) {
                    // GabText events (e.g. HUNGER_of_* common events) embed raw
                    // \N[n] actor-name escape codes; resolve them the same way
                    // drawTextEx does visually, or NVDA reads "N1" literally.
                    setTextTo(this.convertEscapeCharacters(this._text));
                }
            }
        }
    }

    // actually add the sr elements to the game document

    if (document) {
        createSrAnnounceElement();
        createSrAssertiveElement();
        createSrLogElement();
        openSpeechLog();
        startSpeechHelper();

        function togglePause() {
            if (!(SceneManager._scene instanceof Scene_Map)) return false;
            if ($gameMap && $gameMap.isEventRunning()) return false;
            _srMapPaused = !_srMapPaused;
            setTextTo(_srMapPaused ? tr("Paused. Enemies frozen.", "En pausa. Enemigos congelados.") : tr("Resumed.", "Reanudado."), true);
            return true;
        }

        document.addEventListener('keydown', function(event) {
            if (event.keyCode !== 80) return; // P
            if (togglePause()) event.preventDefault();
        });
        window.ScreenReaderAccess.onGamepad('rightTrigger', togglePause);

        // Tab reads draw-only status panels on demand. In battle Tab reads the whole
        // party's HP/MP/states and Shift+Tab reads every living enemy's HP/states
        // (neither side has a focusable status panel — Window_BattleStatus is
        // draw-only and enemies are sprite-only in this front-view setup, so this is
        // the only way to hear them without spamming on every redraw). In the menu
        // actor scenes Tab reads the current actor's attributes (the equip/status
        // attribute panel is also draw-only). Works in any scene exposing actor()
        // (Equip, Status, Skill — all extend Scene_MenuBase).
        // On a gamepad: View, and X + View for the enemies.
        function readStatus(enemies) {
            var scene = SceneManager._scene;
            if (scene instanceof Scene_Battle) {
                setTextTo(enemies ? describeEnemiesBattleStatus() : describePartyBattleStatus(), true);
                return true;
            }
            if (scene instanceof Scene_Map) {
                if ($gameMessage.isBusy()) return false;
                setTextTo(describePartyMapStatus(), true);
                return true;
            }
            if (!scene || typeof scene.actor !== 'function') return false;
            var actor = scene.actor();
            if (!actor) return false;
            setTextTo(actor.name() + ". " + describeActorParams(actor), true);
            return true;
        }

        document.addEventListener('keydown', function(event) {
            if (event.keyCode !== 9) return; // Tab
            if (readStatus(event.shiftKey)) event.preventDefault();
        });
        window.ScreenReaderAccess.onGamepad('view', readStatus);

        if (process.versions.chromium) {
            var majorVersionRegex = /^\d+/;
            var majorVersion = parseInt(process.versions.chromium.match(majorVersionRegex));
            if (majorVersion < 65) {
                addToLog(`Warning: The game you are playing is built using an old version of Chromium, ${process.versions.chromium}, which is less than the recommended version, 65. You may face degraded or no support from the screen reader access plugin.`);
            }
        }
    } else {
        console.log("Unable to create sr-only elements: Cannot find document.");
    }
})();
