/*:
 * @plugindesc Walks the player to the selected map element with one button.
 * @author aefren
 *
 * @param Key
 * @desc Key code that starts and stops the walk. 71 = G.
 * @type number
 * @default 71
 *
 * @help
 * G / press the left stick: walk to the element picked with A / S (or the right
 * stick, or the I list), stop beside it and face it, ready to interact. The
 * confirm sound marks the arrival. Nothing is activated by itself.
 *
 * Moving in any direction, or pressing the button again, stops the walk. So do
 * messages, events, menus, and a visible enemy coming within a few tiles.
 *
 * It does not walk to passages, enemies or traps, and refuses when the only way
 * crosses a trap. Needs InteractableElementsMenu and ExitFinder.
 */
(function () {
    var parameters = PluginManager.parameters('AutoWalk');
    var walkKey = parseInt(parameters['Key']) || 71;

    var ENEMY_NEAR = 3;    // tiles
    var PATIENCE = 60;     // frames to wait for someone standing in the way

    // { eventId, x, y, path, facing, waited, enemy, from } while walking, or null;
    // enemy is the distance to the closest one in sight
    var walk = null;

    function tr(en, es) {
        return window.ScreenReaderAccess.tr(en, es);
    }

    function announce(text) {
        window.ScreenReaderAccess.announce(text, true);
    }

    // The tiles to step on. The last tile of a route is the event's own: it is
    // left out when the event blocks it or would start by being stepped on.
    function plan(event) {
        var route = window.AccessibilityExits.routeTo(event);
        if (!route) {
            announce(tr('No way to reach it', 'No se puede llegar'));
            return null;
        }
        if (!route.safe) {
            announce(tr('No safe way to reach it', 'No hay un camino seguro'));
            return null;
        }
        var path = route.path.slice();
        var standOn = event.page().trigger === 0 && !(event.isNormalPriority() && !event.isThrough());
        var facing = path.length > 0 ? path[path.length - 1].d : 0;
        if (!standOn) path.pop();
        return { eventId: event.eventId(), x: event.x, y: event.y, path: path, facing: facing,
            waited: 0, enemy: enemyDistance(), from: here() };
    }

    function here() {
        return $gamePlayer.x + ',' + $gamePlayer.y;
    }

    function enemyDistance() {
        var elements = window.AccessibilityElements;
        return $gameMap.events().reduce(function (closest, event) {
            var distance = Math.abs(event.x - $gamePlayer.x) + Math.abs(event.y - $gamePlayer.y);
            if (distance >= closest || event._pageIndex < 0 || !event.characterName()) return closest;
            return elements.isLiveEnemy(event) && elements.inSight(event) ? distance : closest;
        }, Infinity);
    }

    function toggleWalk() {
        if (walk) {
            walk = null;
            return true;
        }
        var elements = window.AccessibilityElements;
        if (!elements || !window.AccessibilityExits || !elements.isExploring()) return false;
        if (window.ScreenReaderAccess.isMapPaused()) {
            announce(tr('Paused', 'En pausa'));
            return true;
        }
        var target = elements.target();
        var event = target && target.id ? $gameMap.event(target.id) : null;
        if (!event || event._pageIndex < 0) {
            announce(tr('No element selected', 'No hay ningún objeto seleccionado'));
        } else if (window.AccessibilityTraps && window.AccessibilityTraps.isArmed(event)) {
            announce(tr('It is a trap', 'Es una trampa'));
        } else if (event.isContactPassageEvent() && event.page().trigger !== 0) {
            announce(tr('Exits have to be walked to by hand', 'A las salidas tienes que ir tú'));
        } else if (elements.isLiveEnemy(event)) {
            announce(tr('It is an enemy', 'Es un enemigo'));
        } else {
            walk = plan(event);
        }
        return true;
    }

    function nextStep() {
        var event = $gameMap.event(walk.eventId);
        if (!event || event._pageIndex < 0) {
            walk = null;
            return;
        }
        // starting next to an enemy is allowed, to walk away from it
        var enemy = enemyDistance();
        if (enemy <= ENEMY_NEAR && enemy < walk.enemy) {
            walk = null;
            announce(tr('Enemy near', 'Enemigo cerca'));
            return;
        }
        walk.enemy = enemy;
        // the target moved, or an event moved the player
        if (event.x !== walk.x || event.y !== walk.y || walk.from !== here()) {
            walk = plan(event);
            if (!walk) return;
        }
        if (walk.path.length === 0) {
            if (walk.facing) $gamePlayer.setDirection(walk.facing);
            walk = null;
            window.AccessibilityElements.stop();
            SoundManager.playOk();
            return;
        }
        $gamePlayer.executeMove(walk.path[0].d);
        if ($gamePlayer.isMovementSucceeded()) {
            walk.path.shift();
            walk.waited = 0;
            walk.from = here();
        } else if (++walk.waited > PATIENCE) {
            giveUp();
        }
    }

    function giveUp() {
        walk = null;
        announce(tr('The way is blocked', 'El camino está bloqueado'));
    }

    var _Game_Player_moveByInput = Game_Player.prototype.moveByInput;
    Game_Player.prototype.moveByInput = function () {
        if (walk && (Input.dir4 > 0 || $gameMessage.isBusy())) walk = null;
        if (!walk) {
            _Game_Player_moveByInput.call(this);
        } else if (!this.isMoving()) {
            // Many steps set off a silent event that lasts a few frames: wait for
            // those, and give up on anything longer.
            if (this.canMove()) nextStep();
            else if (++walk.waited > PATIENCE) giveUp();
        }
    };

    var _Scene_Map_stop = Scene_Map.prototype.stop;
    Scene_Map.prototype.stop = function () {
        walk = null;
        _Scene_Map_stop.call(this);
    };

    document.addEventListener('keydown', function (event) {
        if (event.keyCode !== walkKey || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        if (toggleWalk()) event.preventDefault();
    });

    if (window.ScreenReaderAccess && window.ScreenReaderAccess.onGamepad) {
        window.ScreenReaderAccess.onGamepad('leftStickPress', toggleWalk);
    }
})();
