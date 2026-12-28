/*:
 * @plugindesc Interactable Elements Menu
 * @param Trigger Key
 * @desc The keycode used to trigger the interactable elements menu
 * @type text
 * @default 73
 *
 * @param Previous Key
 * @desc Keycode to quick-select the PREVIOUS interactable without opening the menu. Default 65 = A.
 * @type text
 * @default 65
 *
 * @param Next Key
 * @desc Keycode to quick-select the NEXT interactable without opening the menu. Default 83 = S.
 * @type text
 * @default 83
 *
 * @param Beacon Sound
 * @desc SE played as the positional tracking beacon (file in audio/se, no extension).
 * @type text
 * @default Cursor1
 *
 * @param Near Interval
 * @desc Frames between beacon pings when within Near Threshold tiles. 60 = one second.
 * @type number
 * @default 60
 *
 * @param Far Interval
 * @desc Frames between beacon pings beyond Near Threshold tiles. 120 = two seconds.
 * @type number
 * @default 120
 *
 * @param Near Threshold
 * @desc Manhattan distance (in tiles) at or below which the faster Near Interval
 * is used.
 * @type number
 * @default 5
 *
 * @param Max Range
 * @desc Only list interactables within this many tiles (Manhattan). 0 = no limit
 * (list every interactable on the map).
 * @type number
 * @default 12
 *
 * @param Line Of Sight
 * @desc If true, hide interactables behind a wall (a wall tile sits on the
 * straight line between you and them); they reappear once you round the corner.
 * @type boolean
 * @default true
 *
 * @param Hearing Range
 * @desc A/S ONLY: in darkness, elements within this many tiles (Manhattan) are
 * still reachable; beyond it, A/S skips anything not lit by your light or a map
 * light. 0 = A/S ignores lighting. The I menu is never light-gated.
 * @type number
 * @default 2
 *
 * @param Pan Strength
 * @desc Stereo pan strength in percent. 100 = full pan at ~10 tiles of
 * horizontal offset; higher pans harder per tile. Like a panning_strength.
 * @type number
 * @default 110
 *
 * @param Pitch Strength
 * @desc Vertical pitch strength in percent. 100 = +/-50 pitch at ~10 tiles
 * of vertical offset; higher shifts pitch more per tile.
 * @type number
 * @default 110
 *
 * @help
 * Press the trigger key to list interactable elements on the map. Select one
 * with OK (Z / Enter / Space) to start an audio beacon that guides you to it:
 *   - Pan  = horizontal offset (target left/right of the player)
 *   - Pitch = vertical offset (target above = higher, below = lower)
 *   - Repeat rate + volume = distance (closer = faster and louder)
 * The beacon stops as soon as you reach the tile.
 * Press the trigger key again (or cancel in the menu) to stop tracking early.
 *
 * Quick-select (no menu): press the Previous Key (A) / Next Key (S) on the map to
 * cycle through the interactable elements sorted by proximity, hearing each one
 * announced and starting its audio beacon immediately. The list refreshes on
 * every step you take: right after a step, either key announces the closest
 * element; while standing still, A / S walk backward / forward through the list.
 * A tone marks its first and last element.
 *
 * What counts as an interactable: any event whose active page the player can
 * trigger (action button or touch) and that is drawn at normal priority, PLUS
 * corpses (Soul stone / Necromancy prompts) and any below/above-priority event
 * whose active page shows text -- F&H paints floor loot, diggable walls,
 * ritual/sacrificial circles, statues and the like as invisible low-priority
 * triggers, and their prompt text doubles as the menu label. Contact ambushes
 * (battle pages) and floor-collapse "crack" tiles are deliberately excluded:
 * those are EnemySonar's and TrapWarning's domain, threats to warn about, not
 * destinations to guide you onto.
 *
 * CONTACT-TRANSFER THRESHOLDS -- the invisible, silent tiles that carry you to
 * the next room the instant you step on them (DoorSonar's "Passage" sound) --
 * ARE listed and selectable, labelled "Passage"/"Pasaje": you pick one like any
 * other destination, the beacon guides you to it, and reaching the tile
 * transfers you exactly as walking there manually would. Detection mirrors
 * DoorSonar's own 'contact' classification (sprite-less, a Transfer Player
 * command on a player-activatable page, no Battle Processing), so this list
 * and that sonar agree on what counts as a passage.
 *
 * DECORATION AS LANDMARKS. F&H also litters its maps with player-triggerable
 * events whose page is completely EMPTY -- cage bars, blood decals, crates:
 * pure scenery with collision. When such an event still carries an identity
 * (its sprite or editor name: "cage", "blood", "boxes") it is listed in the
 * I menu as a named landmark, so a blind player learns what dresses the room.
 * Selecting one only re-announces it -- no beacon starts, there is nothing to
 * do there -- and the A/S quick-select skips scenery entirely (those keys
 * cycle actionable targets only). Empty events with no identity at all
 * (auto-named, invisible, silent) are dropped from the list: nothing to say,
 * nothing to do.
 *
 * SKILL-GATED LISTENING SPOTS only appear once you can use them. The maps are
 * dotted with invisible "Mastery over insects" spots -- hidden cockroaches
 * that whisper lore and hints, but only to a character who has learned that
 * skill (the game gates the whole interaction behind the MASTERY_OVER_INSECTS
 * switch; without it, pressing the action button does nothing at all). Listing
 * them for a skill-less party filled the menu with dozens of phantom entries
 * (one room has 29) that do nothing when reached. They are now hidden until
 * the skill is learned, at which point they appear and can be walked to like
 * any other interactable. Detection is by shape, not by coordinates: an event
 * whose active page's ENTIRE content sits inside "if MASTERY_OVER_INSECTS is
 * ON" branches (empty else), with the switch id resolved by name from the
 * game's own switch list. Events that merely mention the skill but also do
 * something without it (scarab encounters, soul-learning circles) keep their
 * unconditional content and are listed as always.
 *
 * Two filters (shared by the menu and A/S) keep the list to what you could
 * actually perceive nearby, mirroring EnemySonar:
 *   - Max Range: interactables beyond this Manhattan distance are hidden.
 *   - Line Of Sight: an interactable is hidden if a solid wall tile sits on the
 *     straight line between you and it, so things in adjacent rooms behind a
 *     wall do not show until you round the corner. Wall tiles are read from the
 *     map's passage flags, so this is exact and lighting-agnostic.
 *
 * A/S ALSO RESPECTS LIGHT (the menu does not). Fear & Hunger's darkness is real
 * -- TerraxLighting multiplies the screen with a black mask, so a sighted player
 * only makes out what some light globe reaches (a fresh torch ~6 tiles, bare
 * hands ~5, nothing at all in the Terror & Starvation darkness). Because A/S is
 * the quick "what's right around me" glance, it mirrors that: beyond Hearing
 * Range tiles it skips any element that is not lit -- by your own light globe or
 * by a burning map light (a lit candle, a wall torch, a guard patrolling with a
 * torch). So lighting a torch lets A/S reach farther and losing your light pulls
 * it back to arm's length, just like sight. The I menu is deliberately left
 * unfiltered by light: it is a full survey tool you open on purpose, not a
 * glance, so it still lists everything within Max Range. Without TerraxLighting
 * (other games) A/S is not light-gated either.
 *
 * An already-started beacon is NOT affected by any of these filters: once you
 * pick a target it keeps guiding you even if it passes behind a wall, out of
 * range, or into the dark.
 */

(function () {
    var parameters = PluginManager.parameters('InteractableElementsMenu');
    var triggerKey = parseInt(parameters['Trigger Key']) || 73;
    var prevKey = parseInt(parameters['Previous Key']) || 65;
    var nextKey = parseInt(parameters['Next Key']) || 83;
    var beaconSound = parameters['Beacon Sound'] || 'Cursor1';
    var nearInterval = parseInt(parameters['Near Interval']) || 60;
    var farInterval = parseInt(parameters['Far Interval']) || 120;
    var nearThreshold = parseInt(parameters['Near Threshold']) || 5;
    var panStrength = parseInt(parameters['Pan Strength']);
    if (isNaN(panStrength)) panStrength = 110;
    var pitchStrength = parseInt(parameters['Pitch Strength']);
    if (isNaN(pitchStrength)) pitchStrength = 110;
    // Pitch swing in pitch-units at ~10 tiles: 50 at 100%, 55 at the 110% default.
    var pitchAmp = Math.round(50 * pitchStrength / 100);
    // 0 means unlimited, so respect an explicit 0 instead of falling back.
    var maxRangeParam = parameters['Max Range'];
    var maxRange = (maxRangeParam === undefined || maxRangeParam === '') ? 12 : parseInt(maxRangeParam);
    if (isNaN(maxRange)) maxRange = 12;
    var lineOfSight = parameters['Line Of Sight'] !== 'false'; // default on
    // 0 is a valid choice (A/S ignores lighting), so respect it like Max Range's 0.
    var hearingRangeParam = parameters['Hearing Range'];
    var hearingRange = (hearingRangeParam === undefined || hearingRangeParam === '') ? 2 : parseInt(hearingRangeParam);
    if (isNaN(hearingRange)) hearingRange = 2;
    var menuRequested = false;
    var beaconTimer = 0;
    var beaconDelay = 0; // frames to hold the beacon back
    var trackingTarget = null;
    var trackingMapId = 0;

    // Quick-select cursor: index into the proximity-sorted interactable list,
    // reset on every player step so A/S re-evaluate from where the player now
    // stands. -1 = nothing picked since then: the next press, in either
    // direction, reads the closest element. quickSelectMapId guards against carrying
    // a stale index across a map transition.
    var quickSelectIndex = -1;
    var quickSelectMapId = 0;
    var quickSelectEventId = 0;

    var _Scene_Map_update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function () {
        _Scene_Map_update.call(this);
        if (menuRequested) {
            menuRequested = false;
            if (trackingTarget) {
                if (trackingTarget.route) trackingTarget.route.ended = true;
                stopTracking();
                SoundManager.playCancel();
                announce(tr("Beacon stopped", "Baliza detenida"));
            } else {
                SceneManager.push(Scene_InteractableElementsMenu);
            }
        }

        if (trackingTarget) {
            updateBeacon();
        }
    };

    // keydown reports the physical key, so I works with or without Shift (or
    // Caps Lock). One press is one request, however long the key is held: that
    // way stopping the beacon does not open the menu a frame later.
    document.addEventListener('keydown', function (event) {
        if (event.keyCode !== triggerKey || event.repeat) return;
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        if (requestMenu()) event.preventDefault();
    });

    // Opens the list, stops the beacon if one is active, or closes the list.
    function requestMenu() {
        if (SceneManager._scene instanceof Scene_InteractableElementsMenu) {
            // popping twice would leave the map as well
            if (SceneManager.isSceneChanging()) return false;
            SceneManager._scene.processCancel();
            return true;
        }
        if (!isExploring()) return false;
        menuRequested = true;
        return true;
    }

    // Exploring the map, with no event or message in progress.
    function isExploring() {
        if (!(SceneManager._scene instanceof Scene_Map)) return false;
        // while the map is still loading its windows do not exist yet, and
        // opening a menu then crashes the game
        if (!SceneManager._scene.isActive() || SceneManager.isSceneChanging()) return false;
        if ($gameMap && $gameMap.isEventRunning()) return false;
        // some story scenes show messages from parallel events
        return !($gameMessage && $gameMessage.isBusy());
    }

    if (window.ScreenReaderAccess && window.ScreenReaderAccess.onGamepad) {
        window.ScreenReaderAccess.onGamepad('rightStickPress', requestMenu);
        window.ScreenReaderAccess.onGamepad('rightStickLeft', function () { stepElement(-1); });
        window.ScreenReaderAccess.onGamepad('rightStickRight', function () { stepElement(1); });
    }

    // The right stick walks the elements on the map and inside the list alike.
    function stepElement(direction) {
        if (isExploring()) {
            quickSelect(direction);
            return;
        }
        var scene = SceneManager._scene;
        if (!(scene instanceof Scene_InteractableElementsMenu) || SceneManager.isSceneChanging()) return;
        var list = scene._elementsWindow;
        if (!list || !list.active) return;
        var index = Math.max(0, Math.min(list.maxItems() - 1, list.index() + direction));
        if (index === list.index() && list.maxItems() > 1) {
            window.ScreenReaderAccess.playListBoundary(index, list.maxItems());
            return;
        }
        SoundManager.playCursor();
        window.ScreenReaderAccess.asCursorMove(function () { list.select(index); });
    }

    function Scene_InteractableElementsMenu() {
        this.initialize.apply(this, arguments);
    }

    Scene_InteractableElementsMenu.prototype = Object.create(Scene_MenuBase.prototype);
    Scene_InteractableElementsMenu.prototype.constructor = Scene_InteractableElementsMenu;

    Scene_InteractableElementsMenu.prototype.initialize = function () {
        Scene_MenuBase.prototype.initialize.call(this);
    };

    Scene_InteractableElementsMenu.prototype.create = function () {
        Scene_MenuBase.prototype.create.call(this);
        this.createInteractableElementsWindow();
    };

    Scene_InteractableElementsMenu.prototype.createInteractableElementsWindow = function () {
        if (Utils.RPGMAKER_NAME === "MV") {
            var interactableElementsWindow = new Window_InteractableElementsMenu();
            this._elementsWindow = interactableElementsWindow;
            interactableElementsWindow.setHandler('cancel', interactableElementsWindow.processCancel.bind(interactableElementsWindow));
            this.addWindow(interactableElementsWindow);
        } else if (Utils.RPGMAKER_NAME === "MZ") {
            var rect = new Rectangle(0, 0, 300, 300); // Adjust size as needed
            var interactableElementsWindow = new Window_InteractableElementsMenu(rect);
            this._elementsWindow = interactableElementsWindow;
            interactableElementsWindow.setHandler('cancel', interactableElementsWindow.processCancel.bind(interactableElementsWindow));
            this.addWindow(interactableElementsWindow);
        }
    };

    Scene_InteractableElementsMenu.prototype.processCancel = function () {
        SoundManager.playCancel();
        SceneManager.pop();
    };

    function Window_InteractableElementsMenu() {
        this.initialize.apply(this, arguments);
    }

    Window_InteractableElementsMenu.prototype = Object.create(Window_Command.prototype);
    Window_InteractableElementsMenu.prototype.constructor = Window_InteractableElementsMenu;

    Window_InteractableElementsMenu.prototype.initialize = function (rect) {
        this.filter = "";
        if (Utils.RPGMAKER_NAME === "MV") {
            Window_Command.prototype.initialize.call(this, 0, 0);
            this.select(0);
        } else if (Utils.RPGMAKER_NAME === "MZ") {
            Window_Command.prototype.initialize.call(this, rect);
            this.refresh();
            this.activate();
        }
    };

    Window_InteractableElementsMenu.prototype.numVisibleRows = function () {
        return 10;
    };

    Window_InteractableElementsMenu.prototype.makeCommandList = function () {
        var interactableElements = sortedInteractableElements();

        if (this.filter === "characterName") {
            // update the items to be the interactable elements with a character name
            interactableElements = interactableElements.filter(function (element) {
                return element._characterName && element._characterName != "";
            });
        }

        for (var i = 0; i < interactableElements.length; i++) {
            var element = interactableElements[i];
            this.createCommandFromInteractableElement(element);
        }

        if (this._list.length === 0) {
            this.addCommand(tr("No interactable elements", "No hay elementos interactuables"), null, false);
        } else if (this.filter != "") {
            this.addCommand(tr("Show all elements", "Mostrar todos los elementos"), "", true, { filter: "" });
        } else {
            this.addCommand(tr("Only show elements with a name", "Mostrar solo elementos con nombre"), "", true, { filter: "characterName" });
        }
    };

    Window_InteractableElementsMenu.prototype.drawItem = function (index) {
        var element = this._list[index];
        if (!element) return;

        var rect = this.itemRect(index);
        this.drawText(element.name, rect.x, rect.y, rect.width);
    };

    Window_InteractableElementsMenu.prototype.processOk = function () {
        var element = this._list[this.index()].ext;
        if (!element) return;

        if (element.filter != undefined) {
            // get the current filter
            var currentFilter = element.filter;
            this.filter = currentFilter;
            this.refresh();
            this.select(0);
            SoundManager.playOk();
            return;
        }

        // Scenery is a landmark, not a destination: re-announce it and stay in
        // the menu. No beacon starts -- there is nothing to do there.
        if (element.decoration) {
            announce(element.description);
            SoundManager.playOk();
            return;
        }

        startTrackingElement($gameMap.event(element.id));
        SoundManager.playOk();
        SceneManager.pop();
    };

    Window_InteractableElementsMenu.prototype.processCancel = function () {
        if (trackingTarget) {
            stopTracking();
        }
        SoundManager.playCancel();
        SceneManager.pop();
    };

    Window_InteractableElementsMenu.prototype.createCommandFromInteractableElement = function (element) {
        var elementProjection = {
            x: element.x,
            y: element.y,
            name: deriveEventLabel(element),
            id: element._eventId,
            characterName: element._characterName,
            decoration: element.isDecorationEvent(),
            description: describeElement(element)
        };

        this.addCommand(describeElement(element), elementProjection.id, true, elementProjection);
    }

    // Shared light-perception helper. Every accessibility sonar carries this
    // same block; the first one that loads defines it and the rest reuse it.
    //
    // Fear & Hunger's darkness is real: TerraxLighting multiplies the screen
    // with a black mask, so a sighted player only perceives what some light
    // globe reaches. isLit(x, y) answers "could a sighted player see that tile
    // right now?" -- true when the tile is inside the player's own light globe
    // (current radius in pixels, mirrored into $gameVariables by Terrax;
    // 48 px = 1 tile) or inside the globe of any map light that is burning: an
    // event whose note reads "Light 250 #FFFFFF" / "Fire 450 ..." (candles,
    // wall torches, a torch-carrying priest). Lights with a trailing id
    // ("Light 250 #FFFFFF 77") follow Terrax's "Light on/off" state, and the
    // kill self-switch (Terrax's Kill Switch parameter, C in Fear & Hunger)
    // silences any of them. Positions come from the LIVE events, so a
    // patrolling torch-bearer's glow moves with him. Without TerraxLighting,
    // isLit is always true and the sonars keep their fixed ranges.
    if (!window.AccessibilityLight) window.AccessibilityLight = (function () {
        var TILE = 48; // RPG Maker MV tile size; Terrax radii are in pixels

        function terraxPresent() {
            return typeof Game_Variables !== 'undefined' &&
                typeof Game_Variables.prototype.setRadiusSave === 'function';
        }

        // The player's current light radius in pixels. Terrax mirrors it into
        // $gameVariables on every "Light/Fire radius" command and on each
        // frame of a "radiusgrow" fade; before the first command runs (the
        // first frames of a fresh game) fall back to the plugin's "Player
        // radius" parameter.
        function playerRadiusPx() {
            var v = $gameVariables ? $gameVariables._Terrax_Lighting_Radius : undefined;
            if (typeof v === 'number' && !isNaN(v)) return v;
            var params = PluginManager.parameters('TerraxLighting');
            var fallback = parseInt(params && params['Player radius']);
            return isNaN(fallback) ? 300 : fallback;
        }

        // Map lights, parsed once per map from the static event notes:
        // "Light|Fire <radius> [#color] [B..] [D..] [id]".
        var lightCache = null;
        var lightCacheMapId = -1;

        function mapLights() {
            var mapId = $gameMap.mapId();
            if (lightCache && lightCacheMapId === mapId) return lightCache;
            lightCacheMapId = mapId;
            lightCache = [];
            var events = ($dataMap && $dataMap.events) || [];
            for (var i = 0; i < events.length; i++) {
                var data = events[i];
                if (!data || !data.note) continue;
                var args = data.note.trim().split(/\s+/);
                var kind = args[0].toLowerCase();
                if (kind !== 'light' && kind !== 'fire') continue;
                var radius = Number(args[1]);
                if (isNaN(radius) || radius <= 0) continue;
                // A bare trailing number is the switchable light id; color,
                // B(rightness) and D(irection) arguments are skipped.
                var lightId = 0;
                for (var a = 2; a < args.length; a++) {
                    if (/^\d+$/.test(args[a])) { lightId = Number(args[a]); break; }
                }
                lightCache.push({ eventId: data.id, x: data.x, y: data.y, radius: radius, lightId: lightId });
            }
            return lightCache;
        }

        // Is that map light burning right now? Lights without an id always
        // are; id lights follow Terrax's "Light on/off <id>" state; the kill
        // self-switch turns any of them off.
        function lightIsOn(light) {
            var params = PluginManager.parameters('TerraxLighting');
            var kill = params && params['Kill Switch'];
            if ((kill === 'A' || kill === 'B' || kill === 'C' || kill === 'D') &&
                $gameSelfSwitches.value([$gameMap.mapId(), light.eventId, kill])) {
                return false;
            }
            if (light.lightId > 0) {
                var ids = ($gameVariables.valueLightArrayId && $gameVariables.valueLightArrayId()) || [];
                var states = ($gameVariables.valueLightArrayState && $gameVariables.valueLightArrayState()) || [];
                for (var i = 0; i < ids.length; i++) {
                    if (ids[i] == light.lightId) return !!states[i];
                }
                return false; // an id light that was never switched on
            }
            return true;
        }

        // Squared pixel distance between the centers of two tiles.
        function distPx2(x0, y0, x1, y1) {
            var dx = (x1 - x0) * TILE;
            var dy = (y1 - y0) * TILE;
            return dx * dx + dy * dy;
        }

        function isLit(tx, ty) {
            if (!terraxPresent()) return true;
            var pr = playerRadiusPx();
            if (pr > 0 && distPx2($gamePlayer.x, $gamePlayer.y, tx, ty) <= pr * pr) return true;
            var lights = mapLights();
            for (var i = 0; i < lights.length; i++) {
                var light = lights[i];
                if (!lightIsOn(light)) continue;
                // Live position when the light source moves (torch-bearers).
                var ev = $gameMap.event(light.eventId);
                var lx = ev ? ev.x : light.x;
                var ly = ev ? ev.y : light.y;
                if (distPx2(lx, ly, tx, ty) <= light.radius * light.radius) return true;
            }
            return false;
        }

        return { isLit: isLit };
    })();

    // A solid wall for line-of-sight purposes: a tile impassable from every
    // direction. 0x0f = all four passage bits; checkPassage returns false when
    // the tile blocks them all (a wall), true for open floor. Mirrors EnemySonar.
    function isWallTile(x, y) {
        return !$gameMap.checkPassage(x, y, 0x0f);
    }

    // True unless a wall tile sits strictly between player and target. Walks the
    // straight line (Bresenham) and checks every intermediate tile, skipping the
    // two endpoints (the player's own tile and the target's own tile).
    function hasLineOfSight(x0, y0, x1, y1) {
        var dx = Math.abs(x1 - x0);
        var dy = Math.abs(y1 - y0);
        var sx = x0 < x1 ? 1 : -1;
        var sy = y0 < y1 ? 1 : -1;
        var err = dx - dy;
        var x = x0, y = y0;
        while (true) {
            var e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
            if (x === x1 && y === y1) break;   // reached the target: clear path
            if (isWallTile(x, y)) return false; // a wall blocks the view
        }
        return true;
    }

    // Proximity-sorted (closest first) list of interactable elements, filtered to
    // what the player could perceive nearby: within Max Range and (optionally) not
    // hidden behind a wall. Manhattan distance matches the beacon metric; ties
    // break on event id for a stable order. Shared by the menu and the A/S
    // quick-select. The active beacon reads trackingTarget directly, so it is
    // unaffected by this filtering.
    //
    // applyLight adds the darkness rule (A/S only, not the survey menu): beyond
    // Hearing Range tiles an element is dropped unless it is lit -- by the
    // player's light globe or a burning map light -- so A/S reaches only as far
    // as a sighted player could make things out. See window.AccessibilityLight.
    function sortedInteractableElements(applyLight) {
        var px = $gamePlayer.x;
        var py = $gamePlayer.y;
        var elements = $gameMap.interactableElements().filter(function (e) {
            var dist = Math.abs(e.x - px) + Math.abs(e.y - py);
            var isTrap = window.AccessibilityTraps && window.AccessibilityTraps.isArmed(e);
            // Traps use TrapWarning's scan radius, not this menu's generic
            // Max Range. R and A/S therefore expose the same dangerous tiles.
            if (isTrap && dist > window.AccessibilityTraps.maxScan) return false;
            if (isTrap) return true;
            if (maxRange > 0 && dist > maxRange) return false;
            if (lineOfSight && !hasLineOfSight(px, py, e.x, e.y)) return false;
            if (applyLight && dist > hearingRange && !window.AccessibilityLight.isLit(e.x, e.y)) return false;
            // applyLight doubles as "this is the A/S quick glance": those keys
            // cycle actionable targets only, so scenery landmarks stay in the
            // survey menu and out of the A/S rotation.
            if (applyLight && (e.isDecorationEvent() || isSpent(e))) return false;
            return true;
        });
        elements.sort(function (a, b) {
            var da = Math.abs(a.x - px) + Math.abs(a.y - py);
            var db = Math.abs(b.x - px) + Math.abs(b.y - py);
            return (da - db) || (a._eventId - b._eventId);
        });
        return dedupeMultiTile(elements);
    }

    // "There is nothing left here", "You already searched this shelf"...
    // Bilingual: English + community Spanish translation.
    var SPENT_RE = new RegExp([
        'nothing (?:left|more|of interest|useful|valuable)', 'already (?:been )?(?:searched|looted|checked|looked|gone)',
        '(?:chest|crate|box|barrel|bucket|urn|shelf) is empty',
        'no queda nada', 'ya buscaste', 'ya has (?:buscado|revisado)', 'ya ha(?:n)? sido (?:registrad|revisad|recogid)',
        'sid[oa]s? (?:completamente )?saquead', 'no hay nada (?:especialmente |m[aá]s )?(?:[uú]til|interesante|aqu[ií])',
        '(?:cofre|caja|barril|barril de vino|cubo|urna|estante) est[aá] vac[ií][oa]'
    ].join('|'), 'i');

    // Searched containers and shelves: an earlier page gave something (items,
    // money, a loot common event) and the active one only says that nothing is
    // left. The full list (I) still has them.
    function isSpent(element) {
        if (element._pageIndex < 1 || deriveDoorLabel(element)) return false;
        var pages = element.event().pages;
        var onlyText = pages[element._pageIndex].list.every(function (c) {
            return [0, 101, 401, 108, 408, 230, 250].indexOf(c.code) >= 0;
        });
        var text = pages[element._pageIndex].list.map(function (c) {
            return c.code === 401 ? c.parameters[0] : '';
        }).join(' ');
        if (!onlyText || !SPENT_RE.test(text)) return false;
        var gaveSomething = false;
        for (var p = 0; p < pages.length; p++) {
            for (var i = 0; i < pages[p].list.length; i++) {
                var code = pages[p].list[i].code;
                if (code === 301) return false; // a fallen enemy, not a container
                if (p < element._pageIndex && (code === 117 || (code >= 125 && code <= 128))) gaveSomething = true;
            }
        }
        return gaveSomething;
    }

    // Collapse a multi-tile object into a single entry. F&H spreads one object
    // over several adjacent action-trigger events (a 2x2 guest book on a table, a
    // long altar, a wide bookshelf), each carrying the same prompt text. Several
    // events that share the SAME label and whose tiles touch (including
    // diagonally) are one object, so a flood-fill groups them and keeps only the
    // representative nearest the player — which, since the input is
    // proximity-sorted, is simply the first member seen. Elements with no
    // derivable label are left as-is (each stays its own entry) so unrelated
    // unnamed triggers are never merged.
    function dedupeMultiTile(elements) {
        var labels = elements.map(function (e) { return deriveDoorLabel(e) || deriveEventLabel(e); });
        var used = [];
        var out = [];
        for (var i = 0; i < elements.length; i++) {
            if (used[i]) continue;
            used[i] = true;
            out.push(elements[i]);
            // Adjacent traps are separate dangerous tiles, not one multi-tile
            // object. Keep every armed tile in the A/S rotation.
            if (window.AccessibilityTraps && window.AccessibilityTraps.isArmed(elements[i])) continue;
            var label = labels[i];
            if (!label) continue; // unnamed: never absorbs its neighbours
            var cluster = [elements[i]];
            for (var c = 0; c < cluster.length; c++) {
                for (var j = i + 1; j < elements.length; j++) {
                    if (used[j] || labels[j] !== label) continue;
                    var touching = Math.max(
                        Math.abs(elements[j].x - cluster[c].x),
                        Math.abs(elements[j].y - cluster[c].y)) <= 1;
                    if (touching) { used[j] = true; cluster.push(elements[j]); }
                }
            }
        }
        return out;
    }

    // The spoken/written description of an element: its derived label plus its
    // offset from the player (e.g. "A dead horse... 3 down 2 left, at 9 16").
    function describeElement(element) {
        var label = (window.AccessibilityTraps && window.AccessibilityTraps.isArmed(element)) ?
            window.AccessibilityTraps.label(element) : deriveEventLabel(element);
        var dx = element.x - $gamePlayer.x;
        var dy = element.y - $gamePlayer.y;

        var directions = [];
        if (dy < 0) directions.push(Math.abs(dy) + tr(" up", " arriba"));
        if (dy > 0) directions.push(dy + tr(" down", " abajo"));
        if (dx < 0) directions.push(Math.abs(dx) + tr(" left", " izquierda"));
        if (dx > 0) directions.push(dx + tr(" right", " derecha"));

        var relativeText = directions.length > 0 ? " " + directions.join(" ") + "," : "";
        var name = label || tr("Event ", "Evento ") + element._eventId;
        // a pause before the distance: "Guard 1 down" sounds like "Guard 1"
        if (relativeText && !/[.,:;!?]$/.test(name)) name += ",";

        return name + relativeText + tr(" at ", " en ") + element.x + " " + element.y;
    }

    // Live roaming enemies have no useful map text, but their battle page points
    // to a troop. F&H names enemy parts separately ("Guard [torso]",
    // "Guard [head]"), so collapse those to the creature name first. For every
    // other interactable, editor event names are auto-generated (EV039,
    // EV040...) and the objects are usually invisible action triggers laid over
    // a parallax drawing (a barrel, a crate, a corpse) with no sprite to name.
    // The only human-readable identity is the text the event shows when used,
    // so derive the menu label from the event's first "Show Text" line, then
    // fall back to the character sprite name, then to nothing (caller adds the
    // generic "Event N").
    function deriveEventLabel(element) {
        if (window.AccessibilityTraps && window.AccessibilityTraps.isArmed(element)) {
            return window.AccessibilityTraps.label(element);
        }
        var enemyLabel = deriveLiveEnemyLabel(element);
        if (enemyLabel) return enemyLabel;

        // A visible door announces as the object it IS ("Door"), not as
        // whatever its interaction happens to open with — F&H doors often
        // lead with ambient narration ("You hear voices in your head...")
        // that says nothing about the object. Checked before the decoration
        // branch so an already-opened door (empty active page) is still a
        // door, not sprite-named scenery.
        var doorLabel = deriveDoorLabel(element);
        if (doorLabel) return doorLabel + (isShutDoor(element) ? tr(', locked', ' cerrada') : '');

        // Contact-transfer thresholds are silent and sprite-less by nature;
        // name the object, not whatever (usually nothing) its page contains.
        var passageLabel = derivePassageLabel(element);
        if (passageLabel) return passageLabel;

        // Scenery names itself from its sprite/editor name ("cage", "blood");
        // don't let text from an inactive page mislabel it.
        if (typeof element.isDecorationEvent === 'function' && element.isDecorationEvent()) {
            return decorationLabel(element);
        }

        // A corpse's active page shows the "Soul stone" / Necromancy prompt, not
        // who it was — and that prompt only appears for characters who can use the
        // Soul stone, so it is a poor, player-dependent identity. Name the body
        // after the creature/character it was instead (see deriveCorpseLabel).
        if (typeof element.isCorpseInteractable === 'function' && element.isCorpseInteractable()) {
            return deriveCorpseLabel(element);
        }

        var lists = [];

        // Active page first: respects current switch state (e.g. an opened door
        // showing different text). Guard it — _pageIndex is -1 on erased events.
        try {
            if (typeof element.list === 'function' && element._pageIndex >= 0) {
                lists.push(element.list());
            }
        } catch (e) { /* no active page */ }

        // Then every page, so we still find text even if the active page is silent.
        var data = (typeof element.event === 'function') ? element.event() : null;
        if (data && data.pages) {
            for (var i = 0; i < data.pages.length; i++) {
                lists.push(data.pages[i].list);
            }
        }

        for (var l = 0; l < lists.length; l++) {
            var text = firstSentence(lists[l]);
            if (text) return cleanLabel(text);
        }

        if (element._characterName) {
            // strip the !$ sprite-mode prefixes and turn underscores into spaces:
            // "$seed_mercenary" -> "seed mercenary", "!Flame" -> "Flame".
            var cn = element._characterName.replace(/^[!$]+/, '').replace(/_/g, ' ').trim();
            if (cn) return cn;
        }

        return null;
    }

    // Wording that matches the installed game data (see ScreenReaderAccess).
    function tr(en, es) {
        var api = window.ScreenReaderAccess;
        return api && api.tr ? api.tr(en, es) : en;
    }

    // Visible-door vocabulary, mirroring DoorSonar's DOOR_SPRITE rule so the
    // menu names as "Door" exactly what the door sonar pings as one. The
    // capture group picks the object word; F&H 1 actually ships door/
    // celldoor/2door/big_door/gauntlet_door, elevator, mechanism_of_depths
    // and portal sprites (gate/hatch/ladder are for other games).
    var DOOR_SPRITE = /(door|gate|elevator|mechanism|gauntlet|hatch|ladder|portal)/i;
    var DOOR_LABELS = {
        door: { en: 'Door', es: 'Puerta' },
        gauntlet: { en: 'Door', es: 'Puerta' }, // $gauntlet_door: "gauntlet" matches first
        gate: { en: 'Gate', es: 'Verja' },
        elevator: { en: 'Elevator', es: 'Ascensor' },
        mechanism: { en: 'Mechanism', es: 'Mecanismo' },
        hatch: { en: 'Hatch', es: 'Trampilla' },
        ladder: { en: 'Ladder', es: 'Escalera' },
        portal: { en: 'Portal', es: 'Portal' }
    };

    // A localized object name ("Door"/"Puerta") for events DoorSonar would
    // classify as a REAL door: a door-family sprite on a player-activatable
    // page (trigger 0/1/2). Every page is scanned so a locked, opened or
    // switch-gated door labels the same in any state. A Battle Processing
    // command does not disqualify: F&H stages "force the lock" as a battle
    // against the door itself (troop "Metal_door1"), and live roaming enemies
    // were already claimed by deriveLiveEnemyLabel before this runs. Returns
    // null for everything else, letting the normal text/sprite derivation run.
    function deriveDoorLabel(element) {
        var data = (typeof element.event === 'function') ? element.event() : null;
        if (!data || !data.pages) return null;
        var spriteWord = null;
        for (var p = 0; p < data.pages.length; p++) {
            var page = data.pages[p];
            if (page.trigger < 0 || page.trigger > 2) continue;
            var name = (page.image && page.image.characterName) || '';
            var m = DOOR_SPRITE.exec(name);
            if (m && !spriteWord) spriteWord = m[1].toLowerCase();
        }
        // The sprite may belong to another state of the story: the elevator of the
        // Blood Pit is an open shaft until it arrives. What is there now then
        // describes itself.
        if (spriteWord && element._pageIndex >= 0 && !element.characterName() && !element.tileId() &&
            pageText(element)) return null;
        // Some doors have no sprite at all: the doorway is painted into the
        // tileset and the event is an invisible trigger over it — the
        // catacomb "mystery doors" (door1, "The door seems to be open..."),
        // the floor hatches (hatch2_1) and the outside doors (outsidedoor).
        // Their editor name still says what they are, and a game-wide census
        // found every sprite-less door-named event to be a genuine
        // door/hatch, so the name is a safe second signal.
        if (!spriteWord && data.name) {
            var nm = DOOR_SPRITE.exec(data.name);
            if (nm) spriteWord = nm[1].toLowerCase();
        }
        if (!spriteWord) return null;
        var labels = DOOR_LABELS[spriteWord];
        if (!labels) return null;
        return tr(labels.en, labels.es);
    }

    function pageText(element) {
        return element.page().list.map(function (c) {
            return c.code === 401 ? c.parameters[0] : '';
        }).join(' ').trim();
    }

    // Doors that open freely just open, or ask first; the others explain what
    // holds them shut. Bilingual: English + community Spanish translation.
    var SHUT_RE = /locked|sealed|stuck|blocks your|blocking your|collapsed|no way (?:of|to)|cerrad[ao]|sellad[ao]|atascad[ao]|bloquea|derrumb|no hay forma/i;

    // One drawn door is often several events and only one of them has the text,
    // so the neighbouring parts count too.
    function isShutDoor(element) {
        return $gameMap.events().some(function (part) {
            return part._pageIndex >= 0 && Math.abs(part.x - element.x) <= 1 && Math.abs(part.y - element.y) <= 1 &&
                part.isNormalPriority() && !part.isThrough() && deriveDoorLabel(part) !== null &&
                part.page().list.every(function (c) { return c.code !== 201; }) && SHUT_RE.test(pageText(part));
        });
    }

    var SOFT_GROUND_RE = /ground feels soft|suelo se siente suave/i;
    var PASSAGE_LABEL = { en: 'Passage', es: 'Pasaje' };

    // A localized object name ("Passage"/"Pasaje") for contact-transfer
    // thresholds -- the invisible tiles DoorSonar pings with its Passage
    // Sound. They carry no sprite and no Show Text of their own (silently
    // transferring the player on touch), so without this they fell back to
    // the generic "Event N" and were unselectable landmarks. Returns null for
    // anything else, letting the normal derivation run.
    function derivePassageLabel(element) {
        if (typeof element.isContactPassageEvent !== 'function' || !element.isContactPassageEvent()) return null;
        // a pit the player has to act on, or ground that may give way, describes
        // itself better
        var text = firstSentence(element.list());
        if (text && (element.page().trigger === 0 || SOFT_GROUND_RE.test(text))) return null;
        return tr(PASSAGE_LABEL.en, PASSAGE_LABEL.es);
    }

    // Sprites that are a generic gore pile or crowd filler, not a nameable
    // creature. When a corpse's current page shows one of these we skip it and
    // look elsewhere (troop, earlier page, event name) for the identity.
    var CORPSE_GENERIC_SPRITE = /^(flesh|corpsepile|charred_body|characters_dead|husk|skeleton_arms\d*|people\d*)$/i;

    // Name a corpse after the creature/character it was. Priority, most reliable
    // first:
    //   1. the troop on any "Battle Processing" page -> a downed enemy's true name
    //      ("Guard", "Jaggedjaw", "Isayah"). Read across ALL pages, because the
    //      corpse's active page has no battle command any more.
    //   2. the first non-gore character sprite       -> the creature drawing
    //      ("mercenary", "girl", "moonless"), taken from the earliest page so a
    //      looted body now showing $flesh is still named after its owner. This
    //      also rescues events whose name is a copy-paste leftover (a Moonless
    //      body left named "DeadGirl").
    //   3. the event name, stripped of F&H's Dead*/*DEAD and numbering.
    // Falls back to a plain "Corpse". A skeleton keeps its bare name (no "corpse"
    // suffix). Always returns a non-empty string, so a corpse never shows the
    // Soul-stone prompt again.
    function deriveCorpseLabel(element) {
        var data = (typeof element.event === 'function') ? element.event() : null;
        var name = '';

        // 1. Troop name from any battle page.
        if (data && data.pages) {
            var names = [];
            for (var p = 0; p < data.pages.length && names.length === 0; p++) {
                var list = data.pages[p].list;
                if (!list) continue;
                for (var i = 0; i < list.length; i++) {
                    var c = list[i];
                    if (c.code === 301 && c.parameters && c.parameters[0] === 0) {
                        addTroopEnemyNames(names, c.parameters[1]);
                    }
                }
            }
            if (names.length > 0) name = names.join(', ');
        }

        // 2. First non-gore creature sprite.
        if (!name && data && data.pages) {
            for (var q = 0; q < data.pages.length && !name; q++) {
                var img = data.pages[q].image;
                if (img && img.characterName) {
                    var s = img.characterName.replace(/^[!$]+/, '');
                    if (s && !CORPSE_GENERIC_SPRITE.test(s)) {
                        name = s.replace(/_/g, ' ').replace(/\d+$/g, '').trim();
                    }
                }
            }
        }

        // 3. Event name, cleaned of the Dead*/*DEAD / numbering conventions.
        if (!name && data && data.name && !/^EV\d+$/i.test(data.name)) {
            name = data.name
                .replace(/([a-z])([A-Z])/g, '$1 $2')  // camelCase -> "Dead Knight"
                .replace(/([a-zA-Z])(\d)/g, '$1 $2')   // "guard1" -> "guard 1"
                .replace(/\b(the|dead)\b/gi, ' ')       // drop "the"/"dead" words
                .replace(/\d+/g, ' ')                   // drop bare numbers
                .replace(/\s+/g, ' ')
                .trim();
        }

        name = cleanLabel(name);
        if (!name) return tr('Corpse', 'Cadáver');
        name = name.charAt(0).toUpperCase() + name.slice(1);
        if (/skeleton|corpse|body|remains|carcass|esqueleto|cad[áa]ver|cuerpo|restos/i.test(name)) return name;
        return tr(name + ' corpse', 'Cadáver de ' + name);
    }

    // Mirrors EnemySonar's definition of a live roaming enemy: active page,
    // contact trigger, and Battle Processing. Reads the troop's enemies from the
    // database and removes F&H's body-part suffixes, so a guard announces as
    // "Guard" instead of the first silent text/sprite fallback.
    function deriveLiveEnemyLabel(element) {
        if (!element || element._pageIndex < 0) return null;
        var page;
        try {
            page = (typeof element.page === 'function') ? element.page() : null;
        } catch (e) {
            return null;
        }
        if (!page || !page.list) return null;
        if (page.trigger !== 1 && page.trigger !== 2) return null;

        var names = [];
        var hasBattle = false;
        for (var i = 0; i < page.list.length; i++) {
            var c = page.list[i];
            if (c.code !== 301 || !c.parameters) continue;
            hasBattle = true;
            // RPG Maker MV direct troop designation: [0, troopId, canEscape, canLose].
            if (c.parameters[0] !== 0) continue;
            addTroopEnemyNames(names, c.parameters[1]);
        }
        // No Battle Processing on this page: not an enemy, so let the normal
        // text/sprite-derived label win instead of guessing from the fallbacks below.
        if (!hasBattle) return null;
        if (names.length > 0) return cleanLabel(names.join(", "));

        var data = (typeof element.event === 'function') ? element.event() : null;
        if (data && data.name && !/^EV\d+$/i.test(data.name)) {
            var eventName = data.name.replace(/_/g, ' ').replace(/\d+$/g, '').trim();
            if (eventName) return cleanLabel(eventName);
        }

        if (element._characterName) {
            var sprite = element._characterName.replace(/^[!$]+/, '').replace(/_/g, ' ').replace(/\d+$/g, '').trim();
            if (sprite) return cleanLabel(sprite);
        }

        return null;
    }

    function addTroopEnemyNames(names, troopId) {
        if (typeof $dataTroops === 'undefined' || typeof $dataEnemies === 'undefined') return;
        if (!$dataTroops || !$dataEnemies) return;
        var troop = $dataTroops[troopId];
        if (!troop || !troop.members) return;
        for (var i = 0; i < troop.members.length; i++) {
            var member = troop.members[i];
            var enemy = $dataEnemies[member.enemyId];
            if (!enemy || !enemy.name) continue;
            var name = enemy.name.replace(/\s*\[[^\]]+\]/g, '').trim();
            if (name && names.indexOf(name) < 0) names.push(name);
        }
    }

    // The first sentence of the first message. A message box wraps its text over
    // several 401 lines, so keep adding lines until one ends a sentence.
    function firstSentence(list) {
        if (!list) return null;
        var text = '';
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            if (c.code === 401) text = (text + ' ' + (c.parameters[0] || '')).trim();
            if (text && (c.code !== 401 || /[.!?:…"]$/.test(cleanLabel(text)))) return text;
        }
        return text || null;
    }

    function cleanLabel(text) {
        text = text
            .replace(/\\{1,2}[a-zA-Z]+\[\d+\]/g, '') // \c[n], \v[n], \i[n] escape codes
            .replace(/<[^>]+>/g, ' ')                 // <WordWrap>, <CENTER>, etc.
            .replace(/[\{\}\^]/g, '')                 // size/format escapes
            .replace(/\s+/g, ' ')
            .trim();
        if (text.length > 100) text = text.slice(0, 97).replace(/\s+\S*$/, '') + '...';
        return text;
    }

    function stopTracking() {
        trackingTarget = null;
        beaconTimer = 0;
    }

    function announce(message) {
        if (window.ScreenReaderAccess && window.ScreenReaderAccess.announce) {
            window.ScreenReaderAccess.announce(message, true);
        }
    }

    // For ExitFinder and AutoWalk: the same names, and the same single beacon. A
    // route is { next: function() -> {x, y, dist, turned} for the point to walk to
    // now, or null once there is nowhere left to go }; it gets ended = true when
    // the player stops the beacon.
    window.AccessibilityElements = {
        label: deriveEventLabel,
        doorLabel: deriveDoorLabel,
        isShutDoor: isShutDoor,
        isLiveEnemy: function (element) { return deriveLiveEnemyLabel(element) !== null; },
        isExploring: isExploring,
        inSight: function (element) {
            return hasLineOfSight($gamePlayer.x, $gamePlayer.y, element.x, element.y);
        },
        followRoute: function (route, delay) {
            trackingTarget = { route: route };
            trackingMapId = $gameMap.mapId();
            beaconTimer = 9999;
            beaconDelay = delay || 0;
        },
        // what the beacon points at: { id } of an event, { route }, or null
        target: function () { return trackingTarget; },
        stop: stopTracking
    };

    // Point the audio beacon at a live Game_Event and fire it immediately on the
    // next map frame (the same effect as picking the element from the menu).
    function startTrackingElement(element) {
        // A beacon invites the player to walk to it: never put one on a trap.
        if (window.AccessibilityTraps && window.AccessibilityTraps.isArmed(element)) {
            if (trackingTarget && !trackingTarget.route) stopTracking();
            return;
        }
        trackingTarget = {
            x: element.x,
            y: element.y,
            id: element._eventId,
            name: deriveEventLabel(element)
        };
        trackingMapId = $gameMap.mapId();
        beaconTimer = 9999; // fire on the next frame so the beacon starts at once
        beaconDelay = 0;
    }

    // A / S quick-select: move the cursor through the proximity-sorted list
    // (direction -1 = previous/closer, +1 = next/farther), then announce the
    // element and start its beacon in one go. The first press after a step reads
    // the closest element whichever the direction.
    function quickSelect(direction) {
        // A/S honours lighting (pass true); the survey menu does not.
        var elements = sortedInteractableElements(true);
        if (elements.length === 0) {
            announce(tr("No interactable elements", "No hay elementos interactuables"));
            return;
        }

        if ($gameMap.mapId() !== quickSelectMapId) {
            quickSelectMapId = $gameMap.mapId();
            quickSelectIndex = -1;
        }

        var previousIndex = quickSelectIndex;
        quickSelectIndex += direction;
        if (quickSelectIndex < 0) quickSelectIndex = 0;
        if (quickSelectIndex > elements.length - 1) quickSelectIndex = elements.length - 1;

        var element = elements[quickSelectIndex];
        // pushing against the end of the list: the tone is enough, the element
        // has just been read
        var atEnd = previousIndex === quickSelectIndex && elements.length > 1 &&
            element._eventId === quickSelectEventId;
        quickSelectEventId = element._eventId;
        if (!atEnd) announce(describeElement(element));
        if (window.ScreenReaderAccess && window.ScreenReaderAccess.playListBoundary) {
            window.ScreenReaderAccess.playListBoundary(quickSelectIndex, elements.length);
        }
        startTrackingElement(element);
        // let the first/last tone be heard before the beacon's first ping
        var atBoundary = quickSelectIndex === 0 || quickSelectIndex === elements.length - 1;
        if (atBoundary && elements.length > 1) beaconDelay = 15;
    }

    // Refresh the quick-select cursor on every real step so A/S always start
    // from the now-closest element.
    var _Game_Player_increaseSteps = Game_Player.prototype.increaseSteps;
    Game_Player.prototype.increaseSteps = function () {
        _Game_Player_increaseSteps.call(this);
        quickSelectIndex = -1;
        quickSelectMapId = $gameMap.mapId();
    };

    document.addEventListener('keydown', function (event) {
        if (event.keyCode !== prevKey && event.keyCode !== nextKey) return;
        // Shift+S belongs to the sonar sounds tutorial (SonarTutorialMenu):
        // shifted presses are not quick-select.
        if (event.shiftKey) return;
        if (!isExploring()) return;
        event.preventDefault();
        quickSelect(event.keyCode === prevKey ? -1 : 1);
    });

    // Plays a dedicated SE on a repeating interval to guide the player toward
    // trackingTarget. Direction is encoded in pan (horizontal) and pitch
    // (vertical); distance is encoded in the repeat interval and volume.
    function updateBeacon() {
        // Stop if the player left the map the target lives on.
        if ($gameMap.mapId() !== trackingMapId) {
            stopTracking();
            return;
        }

        var player = $gamePlayer;
        // Prefer the live event coords (handles moving NPCs); fall back to the
        // snapshot captured when the menu entry was built.
        var ev = (trackingTarget.id != null) ? $gameMap.event(trackingTarget.id) : null;
        var tx = ev ? ev.x : trackingTarget.x;
        var ty = ev ? ev.y : trackingTarget.y;
        if (trackingTarget.route) {
            var point = trackingTarget.route.next();
            if (!point) {
                stopTracking();
                return;
            }
            tx = point.x;
            ty = point.y;
            if (point.turned) beaconTimer = 9999; // new direction: say so at once
        }

        var dx = tx - player.x; // + = target to the right
        var dy = ty - player.y; // + = target below (south)
        var dist = Math.abs(dx) + Math.abs(dy);

        // Reached the target: stop silently.
        if (dist === 0) {
            stopTracking();
            return;
        }

        var maxDist = 30;
        var d = Math.min(dist, maxDist);
        // Two fixed cadences: fast within Near Threshold tiles, slow beyond it.
        var interval = (dist <= nearThreshold) ? nearInterval : farInterval;

        if (beaconDelay > 0) {
            beaconDelay--;
            return;
        }
        beaconTimer++;
        if (beaconTimer < interval) return;
        beaconTimer = 0;

        // Pan: full left/right by ~10 tiles of horizontal offset.
        var pan = Math.max(-100, Math.min(100, Math.round(dx / 10 * panStrength)));
        // Pitch: target above raises pitch, below lowers it (+/- pitchAmp over ~10 tiles).
        var pitchOffset = Math.max(-pitchAmp, Math.min(pitchAmp, Math.round(-dy / 10 * pitchAmp)));
        var pitch = 100 + pitchOffset;
        // Volume: louder when near (90) fading to quiet when far (30).
        var volume = Math.round(90 - (d / maxDist) * 60);

        AudioManager.playSe({ name: beaconSound, volume: volume, pitch: pitch, pan: pan });
    }

    // Bilingual regexes: English + community Spanish translation, kept in sync
    // with CorpseSonar / TrapWarning.
    var SOUL_STONE_RE = /soul stone|piedra de alma|piedra alma/i;
    // Pre-placed skeletons raised with the Necromancy skill (see CorpseSonar).
    var NECRO_CORPSE_RE = /necromancy on|skeleton here|skeleton sits here|lone skeleton|nigromancia (?:en|sobre)|hay un esqueleto|esqueleto solitario|^\s*un esqueleto\.\s*$/i;
    function stripCodes(t) {
        return t.replace(/\\[a-z]+\[\d+\]/gi, '').replace(/<[^>]+>/g, ' ');
    }

    // A corpse is an event whose ACTIVE page shows a corpse prompt (Soul stone
    // for player-generated bodies, or a Necromancy/skeleton prompt for pre-placed
    // skeletons) but has no battle command -- the same markers CorpseSonar uses,
    // so the two systems stay in sync. Corpses are priority-0 ("below characters")
    // and so fail isNormalPriority(), but they are lootable/raisable and worth
    // including.
    Game_Event.prototype.isCorpseInteractable = function () {
        if (this._pageIndex < 0) return false;
        if (this.x <= 0 || this.y <= 0) return false;
        if (!this.isTriggerIn([0, 1, 2])) return false;
        var page;
        try { page = (typeof this.page === 'function') ? this.page() : null; } catch (e) { return false; }
        if (!page || !page.list) return false;
        for (var i = 0; i < page.list.length; i++) {
            var c = page.list[i];
            if (c.code === 301) return false; // live enemy, not a corpse
            if (c.code === 401 && c.parameters && c.parameters[0]) {
                var line = c.parameters[0];
                if (SOUL_STONE_RE.test(line) || NECRO_CORPSE_RE.test(stripCodes(line))) return true;
            }
        }
        return false;
    };

    // Decorative scenery: a player-triggerable event whose ACTIVE page runs no
    // commands at all (only the end-of-list marker). F&H builds its set
    // dressing this way -- the upper bars of the girl's cage, blood decals,
    // stacked crates -- events that exist purely to draw a tile and block
    // movement. Interacting with them does nothing.
    Game_Event.prototype.isDecorationEvent = function () {
        if (this._pageIndex < 0) return false;
        if (this.x <= 0 || this.y <= 0) return false;
        if (!this.isTriggerIn([0, 1, 2])) return false;
        var page;
        try { page = (typeof this.page === 'function') ? this.page() : null; } catch (e) { return false; }
        if (!page || !page.list) return false;
        for (var i = 0; i < page.list.length; i++) {
            if (page.list[i].code !== 0) return false;
        }
        return true;
    };

    // The only identity a decoration has is its sprite file or its editor
    // name ("$blood1" / "cage1" -> "blood" / "cage"). Auto-generated EVxxx
    // names don't count. Returns null for anonymous scenery, which is then
    // dropped from the menu entirely.
    function decorationLabel(element) {
        var raw = element._characterName || '';
        if (!raw) {
            var data = (typeof element.event === 'function') ? element.event() : null;
            if (data && data.name && !/^EV\d+$/i.test(data.name)) raw = data.name;
        }
        raw = raw.replace(/^[!$]+/, '').replace(/_/g, ' ').replace(/\d+$/, '').trim();
        return raw || null;
    }

    // Hazard tiles that show text but are traps, not destinations: the floor-
    // collapse "crack" tiles fire on contact and would otherwise be listed (and
    // the beacon would guide the player straight onto them).
    var HAZARD_RE = /crack underneath your feet|crujido debajo de tus pies/i;

    // Interactables drawn below or above the player (priority 0 or 2) fail
    // isNormalPriority() and so never made the list, yet F&H implements much of
    // its content exactly that way: floor loot ("You pick up a Blue herb."),
    // diggable spots ("The wall feels soft around here."), the ritual and
    // sacrificial circles ("Create a Blood portal?"), statues, planting soil...
    // all invisible action triggers painted into the parallax. Admit an event of
    // ANY priority when its ACTIVE page is player-activatable and shows text --
    // the text doubles as the menu label, and requiring it keeps silent
    // priority-0 events (contact-transfer thresholds, DoorSonar's domain) out.
    // Battle pages (contact ambushes) and known hazards stay excluded: they are
    // threats to warn about (EnemySonar / TrapWarning), not places to guide to.
    Game_Event.prototype.isLowPriorityInteractable = function () {
        if (this._pageIndex < 0) return false;
        if (this.x <= 0 || this.y <= 0) return false;
        if (!this.isTriggerIn([0, 1, 2])) return false;
        var data = (typeof this.event === 'function') ? this.event() : null;
        if (data && data.name && /trap/i.test(data.name)) return false;
        var page;
        try { page = (typeof this.page === 'function') ? this.page() : null; } catch (e) { return false; }
        if (!page || !page.list) return false;
        var hasText = false;
        for (var i = 0; i < page.list.length; i++) {
            var c = page.list[i];
            if (c.code === 301) return false; // contact ambush: not a destination
            if (c.code === 401 && c.parameters && c.parameters[0] && c.parameters[0].trim()) {
                if (HAZARD_RE.test(stripCodes(c.parameters[0]))) return false;
                hasText = true;
            }
        }
        return hasText;
    };

    // "Mastery over insects" listening spots: invisible hidden-cockroach events
    // that whisper lore, but ONLY to a character who has learned that skill --
    // the game wraps the whole interaction in "if MASTERY_OVER_INSECTS switch is
    // ON" and does nothing otherwise. For a skill-less party they are phantom
    // interactables (press the button, nothing happens), so they are hidden
    // until the switch turns on.
    //
    // The switch id is resolved by NAME from the game's own switch list, not
    // hard-coded, so this survives data reshuffles and is simply inert in games
    // without such a switch.
    var insectSwitchId = null; // lazy: -1 = no such switch, feature off

    function insectMasterySwitchId() {
        if (insectSwitchId === null) {
            var switches = ($dataSystem && $dataSystem.switches) || [];
            insectSwitchId = switches.indexOf('MASTERY_OVER_INSECTS');
        }
        return insectSwitchId;
    }

    // A listening spot's active page has a precise shape (verified against all
    // 66 such pages in the game): every top-level command is an "if
    // MASTERY_OVER_INSECTS is ON" branch (code 111 on that switch), its Else is
    // empty, and nothing else sits at the top level. Any unconditional content,
    // any other branch condition, or any Else content means the event does
    // something without the skill, so it is NOT a pure listening spot and stays
    // listed.
    Game_Event.prototype.isInsectListeningSpot = function () {
        var switchId = insectMasterySwitchId();
        if (switchId <= 0) return false;
        if (this._pageIndex < 0) return false;
        var page;
        try { page = (typeof this.page === 'function') ? this.page() : null; } catch (e) { return false; }
        if (!page || !page.list) return false;
        var sawInsectBranch = false;
        var inElse = false;
        for (var i = 0; i < page.list.length; i++) {
            var c = page.list[i];
            if (c.indent === 0) {
                if (c.code === 111) {
                    // Branch must be exactly "switch MASTERY_OVER_INSECTS == ON".
                    if (c.parameters[0] !== 0 || c.parameters[1] !== switchId ||
                        c.parameters[2] !== 0) return false;
                    sawInsectBranch = true;
                    inElse = false;
                } else if (c.code === 411) {
                    inElse = true;
                } else if (c.code === 412) {
                    inElse = false;
                } else if (c.code !== 0) {
                    return false; // unconditional content: works without the skill
                }
            } else if (inElse && c.code !== 0) {
                return false; // Else content: does something without the skill
            }
        }
        return sawInsectBranch;
    };

    Game_Map.prototype.interactableElements = function () {
        return this.events().filter(function (event) {
            if (event.x <= 0 || event.y <= 0) return false;
            if (window.AccessibilityTraps && window.AccessibilityTraps.isArmed(event)) return true;
            // Insect listening spots are silent to a skill-less party: hide
            // them until MASTERY_OVER_INSECTS is on.
            if (event.isInsectListeningSpot() &&
                !$gameSwitches.value(insectMasterySwitchId())) return false;
            // Empty-page scenery: keep it as a named landmark when a sprite or
            // editor name identifies it (cage bars, blood, crates); drop the
            // anonymous leftovers (invisible EVxxx events with nothing in them).
            if (event.isDecorationEvent()) return !!decorationLabel(event);
            return event.isInteractable() || event.isCorpseInteractable() ||
                event.isLowPriorityInteractable() || event.isContactPassageEvent();
        });
    };

    Game_Event.prototype.isInteractable = function () {
        return this.isTriggerIn([0, 1, 2]) && this.isNormalPriority();
    };

    // A contact-transfer threshold: the invisible, seamless room-edge tiles
    // that carry the player to the next map the instant they are touched.
    // Mirrors DoorSonar's 'contact' classification (same sonar, same list):
    // sprite-less across every page and no Battle Processing anywhere (an
    // enemy that grabs you elsewhere is EnemySonar's, not a passage). A
    // sprite-carrying transfer (a real door, an NPC) is never a contact
    // passage -- that is deriveDoorLabel's or the normal text/sprite path's
    // territory.
    //
    // Stricter than DoorSonar in two ways, because this list GUIDES the
    // player onto the tile:
    //   - The Transfer Player (201) must sit on the ACTIVE page: stepping
    //     there must transfer you NOW. Scanning every page listed dormant
    //     tiles -- F&H gates banks of events behind story switches, and an
    //     event whose transfer lives on a switched-off page does nothing yet.
    //     (A fully dormant event, _pageIndex -1, has no active page at all.)
    //   - Floor-collapse cracks carry a 201 too -- the FALL to the map below.
    //     A hole is a hazard (TrapWarning's domain), never a destination, so
    //     trap-named events and crack-text events are excluded outright.
    Game_Event.prototype.isContactPassageEvent = function () {
        if (this._pageIndex < 0) return false;
        // some maps have real exits on their very first column
        if (this.x <= 0 && this.y <= 0) return false;
        var data = (typeof this.event === 'function') ? this.event() : null;
        if (!data || !data.pages) return false;
        if (data.name && /trap/i.test(data.name)) return false;

        var sprite = '';
        for (var p = 0; p < data.pages.length; p++) {
            var page = data.pages[p];
            var list = page.list;
            if (list) {
                for (var i = 0; i < list.length; i++) {
                    var c = list[i];
                    if (c.code === 301) return false; // enemy grab/transfer: not a passage
                    if (c.code === 401 && c.parameters && c.parameters[0] &&
                        HAZARD_RE.test(stripCodes(c.parameters[0]))) {
                        return false; // floor-collapse crack: a hazard, not a passage
                    }
                }
            }
            if (!sprite && page.image && page.image.characterName) sprite = page.image.characterName;
        }
        if (sprite) return false;

        var active;
        try { active = (typeof this.page === 'function') ? this.page() : null; } catch (e) { return false; }
        if (!active || !active.list) return false;
        if (active.trigger < 0 || active.trigger > 2) return false;
        for (var j = 0; j < active.list.length; j++) {
            if (active.list[j].code === 201) return true;
        }
        return false;
    };
})();
