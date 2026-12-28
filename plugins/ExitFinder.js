/*:
 * @plugindesc Finds the exits of the current map and guides the player to them
 * along a walkable route.
 * @author aefren
 *
 * @param Key
 * @desc Key code that steps through the exits (Shift + key goes back). 69 = E.
 * @type number
 * @default 69
 *
 * @help
 * E / right stick down: next exit. Shift+E / right stick up: previous exit.
 * The first press after a step reads the exit being followed, or else the
 * closest one.
 *
 * Exits are listed by walking distance, however far they are and whatever walls
 * lie in between: "Passage to Level 1 - Backyard, 23 steps, first 5 up". The
 * destination is named only once it has been visited. The beacon of
 * InteractableElementsMenu then sounds from the end of the current straight
 * stretch, and moves on to the next one at each corner.
 *
 * An exit is a contact passage, a closed door, or anything else the player can
 * activate that leads elsewhere (stairs, hatches, holes to climb down). Only
 * exits that can be reached on foot right now are listed: what lies behind a
 * closed door, a hidden wall or a missing key stays unknown until it is open.
 * Doors that something holds shut are listed after everything else, and so is
 * ground that may give way. Scenes that carry the player off through a battle,
 * and floors that crack, are not exits. Routes avoid armed traps and ambush tiles when there is a way around.
 */
(function () {
    var parameters = PluginManager.parameters('ExitFinder');
    var exitKey = parseInt(parameters['Key']) || 69;

    // directions as in the engine: 2 down, 4 left, 6 right, 8 up
    var DIRECTIONS = [2, 4, 6, 8];
    var DIRECTION_NAMES = {
        2: { en: 'down', es: 'abajo' },
        4: { en: 'left', es: 'izquierda' },
        6: { en: 'right', es: 'derecha' },
        8: { en: 'up', es: 'arriba' }
    };

    function tr(en, es) {
        return window.ScreenReaderAccess.tr(en, es);
    }

    function isTrap(event) {
        return !!window.AccessibilityTraps && window.AccessibilityTraps.isArmed(event);
    }

    function activePage(event) {
        return event._pageIndex >= 0 ? event.page() : null;
    }

    function blocksWay(event) {
        return event._pageIndex >= 0 && event.isNormalPriority() && !event.isThrough();
    }

    // ---- Which events are exits -------------------------------------------

    // Soft ground may drop the player to the level below. In places it is the only
    // way on, so it is listed, but last and under its own text.
    var SOFT_GROUND_RE = /ground feels soft|suelo se siente suave/i;

    function isSoftGround(event) {
        return event.page().list.some(function (c) {
            return c.code === 401 && SOFT_GROUND_RE.test(c.parameters[0]);
        });
    }

    function transfers(event) {
        var page = activePage(event);
        if (!page || page.trigger > 2) return [];
        return page.list.filter(function (c) { return c.code === 201; });
    }

    function hasBattle(event) {
        return event.event().pages.some(function (page) {
            return page.list.some(function (c) { return c.code === 301; });
        });
    }

    // The seamless tiles that lead elsewhere as soon as they are stepped on.
    function isThreshold(event) {
        return event.isContactPassageEvent() && event.page().trigger !== 0;
    }

    // Invisible tiles that start a scripted fight or capture when stepped on.
    function isAmbush(event) {
        var page = activePage(event);
        return !!page && (page.trigger === 1 || page.trigger === 2) && page.moveType === 0 &&
            !event.characterName() && page.list.some(function (c) { return c.code === 301; });
    }

    // 'passage' (taken by stepping on it), 'door', 'other', or null.
    function exitKind(event) {
        var page = activePage(event);
        if (!page || page.trigger > 2) return null;
        if (window.AccessibilityTraps && window.AccessibilityTraps.isTrap(event)) return null;
        if (isSoftGround(event)) return 'other';
        if (isThreshold(event)) return 'passage';
        var leads = transfers(event).length > 0;
        // an open door that leads nowhere by itself is just part of the way
        if (window.AccessibilityElements.doorLabel(event)) return leads || blocksWay(event) ? 'door' : null;
        if (!leads || event.characterName() || hasBattle(event)) return null;
        return 'other';
    }

    // ---- Walking distances -------------------------------------------------

    function stepFrom(x, y, d) {
        return { x: $gameMap.roundXWithDirection(x, d), y: $gameMap.roundYWithDirection(y, d) };
    }

    function tileKey(x, y) {
        return y * $gameMap.width() + x;
    }

    // A dangerous tile weighs more than any detour, so routes cross as few of
    // them as possible, and only then look for the shortest way.
    var DANGER = 100000;

    // How far every reachable tile is from the player: { cost, danger }, both by
    // tile. Enemies and other walkers are ignored, since they move. Passages stop
    // the search: stepping on one leaves the map.
    function measure() {
        var blocked = {};
        var danger = {};
        var tileEvents = {};
        $gameMap.events().forEach(function (event) {
            var key = tileKey(event.x, event.y);
            if (event.isTile() && !event.isThrough()) (tileEvents[key] = tileEvents[key] || []).push(event);
            var page = activePage(event);
            if (!page) return;
            var walks = page.moveType !== 0 || window.AccessibilityElements.isLiveEnemy(event);
            // anything that carries the player off when stepped on, drawn doors
            // included, ends the way
            var leaves = page.trigger !== 0 && transfers(event).length > 0 && !isAmbush(event);
            if (((blocksWay(event) || leaves) && !walks) || isThreshold(event)) blocked[key] = true;
            if (isTrap(event) || isAmbush(event) || isSoftGround(event)) danger[key] = true;
        });

        var none = [];
        var cost = {};
        // tiles waiting to be visited: waiting[dangers crossed][steps]
        var waiting = [[[{ x: $gamePlayer.x, y: $gamePlayer.y }]]];
        function visit(tile, dangers, steps) {
            var key = tileKey(tile.x, tile.y);
            if (cost[key] !== undefined) return;
            cost[key] = dangers * DANGER + steps;
            DIRECTIONS.forEach(function (d) {
                var to = stepFrom(tile.x, tile.y, d);
                var toKey = tileKey(to.x, to.y);
                if (cost[toKey] !== undefined || blocked[toKey]) return;
                if (!$gamePlayer.isMapPassable(tile.x, tile.y, d)) return;
                var level = dangers + (danger[toKey] ? 1 : 0);
                waiting[level] = waiting[level] || [];
                (waiting[level][steps + 1] = waiting[level][steps + 1] || []).push(to);
            });
        }
        // The engine scans every event for each tile it checks; answer that from
        // the table above while searching.
        $gameMap.tileEventsXy = function (x, y) { return tileEvents[tileKey(x, y)] || none; };
        try {
            for (var level = 0; level < waiting.length; level++) {
                for (var steps = 0; steps < waiting[level].length; steps++) {
                    (waiting[level][steps] || none).forEach(function (tile) { visit(tile, level, steps); });
                }
            }
        } finally {
            delete $gameMap.tileEventsXy;
        }
        return { cost: cost, danger: danger };
    }

    // The walk to an event, as a list of tiles after the player's own; the last
    // one is the event's. Null when it cannot be reached. An event behind a
    // counter is reached from the other side of it, as in the engine.
    function walkTo(event, map) {
        var cost = map.cost;
        var x = event.x, y = event.y;
        var path = [];
        var heading = 0;
        if (cost[tileKey(x, y)] === undefined) {
            // not walkable itself: come from the closest neighbouring tile
            var solid = blocksWay(event);
            var best = null;
            DIRECTIONS.forEach(function (d) {
                var near = stepFrom(x, y, 10 - d);
                var reached = cost[tileKey(near.x, near.y)];
                if (reached === undefined || (best && best.cost <= reached)) return;
                if (!solid && !$gamePlayer.isMapPassable(near.x, near.y, d)) return;
                best = { x: near.x, y: near.y, cost: reached, d: d };
            });
            if (!best && solid) {
                DIRECTIONS.forEach(function (d) {
                    var counter = stepFrom(x, y, 10 - d);
                    var near = stepFrom(counter.x, counter.y, 10 - d);
                    var reached = cost[tileKey(near.x, near.y)];
                    if (reached === undefined || (best && best.cost <= reached)) return;
                    if (!$gameMap.isCounter(counter.x, counter.y)) return;
                    best = { x: near.x, y: near.y, cost: reached, d: d };
                });
            }
            if (!best) return null;
            path.push({ x: x, y: y, d: best.d });
            x = best.x;
            y = best.y;
            heading = best.d;
        }
        // back to the player, turning as little as possible
        while (cost[tileKey(x, y)] > 0) {
            var wanted = cost[tileKey(x, y)] - 1 - (map.danger[tileKey(x, y)] ? DANGER : 0);
            var options = DIRECTIONS.filter(function (d) {
                var before = stepFrom(x, y, 10 - d);
                return cost[tileKey(before.x, before.y)] === wanted &&
                    $gamePlayer.isMapPassable(before.x, before.y, d);
            });
            heading = options.indexOf(heading) >= 0 ? heading : options[0];
            path.unshift({ x: x, y: y, d: heading });
            var previous = stepFrom(x, y, 10 - heading);
            x = previous.x;
            y = previous.y;
        }
        return path;
    }

    // Exits that can be reached on foot, closest first; doors held shut and soft
    // ground go last.
    function findExits() {
        var map = measure();
        var exits = [];
        $gameMap.events().filter(exitKind).forEach(function (event) {
            var path = walkTo(event, map);
            if (path && path.length > 0) exits.push({ event: event, kind: exitKind(event), path: path,
                last: isSoftGround(event) || (exitKind(event) === 'door' && window.AccessibilityElements.isShutDoor(event)) });
        });
        exits.sort(function (a, b) {
            return (a.last - b.last) || (a.path.length - b.path.length) || (a.event.eventId() - b.event.eventId());
        });
        return onePerOpening(exits);
    }

    // A wide passage or a double door is several events side by side; keep the
    // closest one.
    function onePerOpening(exits) {
        var grouped = [];
        var result = [];
        exits.forEach(function (first, i) {
            if (grouped[i]) return;
            result.push(first);
            var group = [first];
            for (var g = 0; g < group.length; g++) {
                exits.forEach(function (other, j) {
                    if (grouped[j] || other === first || other.kind !== first.kind) return;
                    if (Math.max(Math.abs(other.event.x - group[g].event.x),
                        Math.abs(other.event.y - group[g].event.y)) > 1) return;
                    grouped[j] = true;
                    group.push(other);
                });
            }
        });
        return result;
    }

    // ---- Names -------------------------------------------------------------

    // Names of the maps visited so far, kept in the save file.
    function visitedMaps() {
        return $gameSystem._a11yVisitedMaps = $gameSystem._a11yVisitedMaps || {};
    }

    var _Scene_Map_onMapLoaded = Scene_Map.prototype.onMapLoaded;
    Scene_Map.prototype.onMapLoaded = function () {
        _Scene_Map_onMapLoaded.call(this);
        visitedMaps()[$gameMap.mapId()] = $gameMap.displayName();
    };

    function destination(event) {
        var visited = visitedMaps();
        var names = transfers(event).map(function (c) {
            var direct = c.parameters[0] === 0 && c.parameters[1] !== $gameMap.mapId();
            return direct ? visited[c.parameters[1]] : '';
        }).filter(Boolean);
        return names.length > 0 ? tr(' to ', ' a ') + names[0] : '';
    }

    // Length of the first straight stretch of a path.
    function firstStretch(path) {
        var length = 1;
        while (length < path.length && path[length].d === path[0].d) length++;
        return length;
    }

    function describe(exit) {
        var total = exit.path.length;
        var stretch = firstStretch(exit.path);
        var name = window.AccessibilityElements.label(exit.event) || tr('Exit', 'Salida');
        var way = DIRECTION_NAMES[exit.path[0].d];
        return name.replace(/[.,:;]+$/, '') + destination(exit.event) + ', ' +
            total + (total === 1 ? tr(' step', ' paso') : tr(' steps', ' pasos')) + ', ' +
            (stretch < total ? tr('first ', 'primero ') + stretch + ' ' : '') + tr(way.en, way.es);
    }

    // ---- Route for the beacon ----------------------------------------------

    function Route(exit) {
        this.eventId = exit.event.eventId();
        this.mapId = $gameMap.mapId();
        this.ended = false;
        this.path = exit.path;
        this.at = tileKey($gamePlayer.x, $gamePlayer.y);
        this.heading = 0;
    }

    Route.prototype.next = function () {
        var point = this.nextCorner();
        if (!point) this.ended = true;
        return point;
    };

    // Where to walk to now: the end of the current straight stretch.
    Route.prototype.nextCorner = function () {
        var event = $gameMap.event(this.eventId);
        var here = tileKey($gamePlayer.x, $gamePlayer.y);
        if (here !== this.at) {
            this.at = here;
            var index = -1;
            this.path.forEach(function (tile, i) {
                if (tileKey(tile.x, tile.y) === here) index = i;
            });
            if (index >= 0) {
                this.path = this.path.slice(index + 1);
            } else {
                // strayed from the path: find a new one from here
                var path = event && walkTo(event, measure());
                if (!path) {
                    window.ScreenReaderAccess.announce(tr('The way is blocked', 'El camino está bloqueado'));
                    return null;
                }
                this.path = path;
            }
        }
        // arrived, or the door on the way has been opened
        if (this.path.length === 0 || !event || !exitKind(event)) return null;
        var stretch = firstStretch(this.path);
        var end = this.path[stretch - 1];
        var turned = end.d !== this.heading;
        this.heading = end.d;
        return { x: end.x, y: end.y, dist: stretch, turned: turned };
    };

    // ---- Controls ----------------------------------------------------------

    var selected = -1; // -1 = nothing picked since the last step
    // The exit picked last. Looking at an element takes the beacon away from it,
    // so the next press comes back to it.
    var followed = null;

    var _Game_Player_increaseSteps = Game_Player.prototype.increaseSteps;
    Game_Player.prototype.increaseSteps = function () {
        _Game_Player_increaseSteps.call(this);
        selected = -1;
    };

    function selectExit(direction) {
        if (!window.AccessibilityElements || !window.AccessibilityElements.isExploring()) return false;
        var exits = findExits();
        if (exits.length === 0) {
            window.ScreenReaderAccess.announce(tr('No exit within reach', 'Ninguna salida al alcance'), true);
            return true;
        }
        var route = followed && !followed.ended && followed.mapId === $gameMap.mapId() ? followed : null;
        var target = window.AccessibilityElements.target();
        if (route && (!target || target.route !== route)) selected = -1;
        var previous = selected;
        if (selected < 0) {
            selected = 0;
            exits.forEach(function (exit, i) {
                if (route && exit.event.eventId() === route.eventId) selected = i;
            });
        } else {
            selected = Math.max(0, Math.min(exits.length - 1, selected + direction));
        }
        // at the end of the list the tone is enough
        if (previous !== selected || exits.length === 1) {
            window.ScreenReaderAccess.announce(describe(exits[selected]), true);
        }
        window.ScreenReaderAccess.playListBoundary(selected, exits.length);
        var atBoundary = exits.length > 1 && (selected === 0 || selected === exits.length - 1);
        followed = new Route(exits[selected]);
        window.AccessibilityElements.followRoute(followed, atBoundary ? 15 : 0);
        return true;
    }

    document.addEventListener('keydown', function (event) {
        if (event.keyCode !== exitKey || event.ctrlKey || event.altKey || event.metaKey) return;
        if (selectExit(event.shiftKey ? -1 : 1)) event.preventDefault();
    });

    if (window.ScreenReaderAccess && window.ScreenReaderAccess.onGamepad) {
        window.ScreenReaderAccess.onGamepad('rightStickUp', function () { selectExit(-1); });
        window.ScreenReaderAccess.onGamepad('rightStickDown', function () { selectExit(1); });
    }

    // The walk to an event, for AutoWalk: { path, safe } or null. Safe means that
    // no tile before the event's own is dangerous.
    function routeTo(event) {
        var map = measure();
        var path = walkTo(event, map);
        return path && {
            path: path,
            safe: path.slice(0, -1).every(function (tile) { return !map.danger[tileKey(tile.x, tile.y)]; })
        };
    }

    // find and describe are there for automated checks.
    window.AccessibilityExits = { find: findExits, describe: describe, routeTo: routeTo };
})();
