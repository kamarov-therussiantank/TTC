window.UIMineSprite = class UIMineSprite extends Phaser.Sprite {
    constructor(game, gameController, activateSound, tripSound, detonateSound) {
        // Call super.
        super(game, 0, 0, "game", "mine");

        this.activateSound = activateSound;
        this.tripSound = tripSound;
        this.detonateSound = detonateSound;

        this.anchor.setTo(0.5, 0.5);
        this.scale.setTo(UIConstants.GAME_ASSET_SCALE, UIConstants.GAME_ASSET_SCALE);

        this.gameController = gameController;

		const frameData = game.cache && game.cache.getFrameData("game");
		const glowFrame = frameData && frameData.getFrameByName("mineGlow01") ? "mineGlow01" : "mineGlow";
		const trippedGlowFrame = frameData && frameData.getFrameByName("mineGlow02") ? "mineGlow02" : "mineGlow";
		this.glow = this.addChild(new Phaser.Image(game, 0, 0, "game", glowFrame));
		this.glowTripped = this.addChild(new Phaser.Image(game, 0, 0, "game", trippedGlowFrame));
		this.glow.anchor.setTo(0.5, 0.5);
		this.glowTripped.anchor.setTo(0.5, 0.5);
		this.glow.alpha = 0.0;
		this.glowTripped.alpha = 0.0;
		if (glowFrame === trippedGlowFrame) {
		    this.glowTripped.tint = 0xff4040;
		}

        // Disable mine.
        this.kill();
    }

    static {
        (function installMineSpriteRuntimeHook() {
        const Phaser = window.Phaser;
        const status = window.__TTC_UI_HOOKS__ || (window.__TTC_UI_HOOKS__ = {});
        if (!Phaser || !Phaser.Sprite || !Phaser.Image) {
            console.error("TTC mine effects were not installed: Phaser.Sprite/Image is unavailable.");
            return;
        }

        const spritePrototype = Phaser.Sprite.prototype;
        if (spritePrototype.__ttcMineEffectsInstalled) {
            return;
        }
        spritePrototype.__ttcMineEffectsInstalled = true;
        status.mineHookInstalled = true;
        status.mineSpritesDetected = status.mineSpritesDetected || 0;
        console.info("TTC mine runtime hook installed.");

        function isMine(sprite) {
            const frameName = sprite.frameName || (sprite.frame && sprite.frame.name) || "";
            const mineFrame = frameName === "mine" || /(?:^|\/)mine(?:-[a-f0-9]+)?\.(?:png|avif)$/i.test(frameName);
            return mineFrame && (typeof sprite.activate === "function" || typeof sprite.trip === "function");
        }

        function getFrameData(sprite) {
            const cache = sprite.game && sprite.game.cache;
            if (!cache || typeof cache.getFrameData !== "function") {
                return null;
            }

            const keys = [sprite.key, "game"];
            for (let i = 0; i < keys.length; i++) {
                if (!keys[i]) {
                    continue;
                }
                const frameData = cache.getFrameData(keys[i]);
                if (frameData) {
                    return { key: keys[i], data: frameData };
                }
            }
            return { key: "game", data: null };
        }

        function resolveGlowFrames(sprite) {
            const atlas = getFrameData(sprite);
            const hasFrame = name => atlas.data && atlas.data.getFrameByName(name);
            const active = hasFrame("mineGlow01") ? "mineGlow01" : "mineGlow";
            const tripped = hasFrame("mineGlow02") ? "mineGlow02" : "mineGlow";
            return {
                key: atlas.key,
                active: active,
                tripped: tripped
            };
        }

        function makeGlow(sprite, currentGlow, frameName, tint, key) {
            if (currentGlow && currentGlow.frameName === frameName && currentGlow.key === key) {
                currentGlow.tint = tint;
                currentGlow.alpha = 0.0;
                return currentGlow;
            }
            if (currentGlow) {
                sprite.removeChild(currentGlow);
                currentGlow.destroy();
            }

            const glow = sprite.addChild(new Phaser.Image(sprite.game, 0, 0, key, frameName));
            glow.anchor.setTo(0.5, 0.5);
            glow.alpha = 0.0;
            glow.tint = tint;
            return glow;
        }

        function stopTween(tween) {
            if (tween && typeof tween.stop === "function") {
                tween.stop();
            }
        }

        function stopGlow(sprite) {
            stopTween(sprite.glowTween);
            sprite.glowTween = null;
            if (sprite.glow) {
                sprite.glow.alpha = 0.0;
            }
            if (sprite.glowTripped) {
                sprite.glowTripped.alpha = 0.0;
            }
        }

        function showGlow(sprite, tripped) {
            stopGlow(sprite);
            const glow = tripped ? sprite.glowTripped : sprite.glow;
            if (!glow || !sprite.game || !sprite.game.add || !sprite.game.add.tween) {
                return;
            }

            sprite.glowTween = sprite.game.add.tween(glow).to(
                { alpha: 1.0 },
                tripped ? 100 : 200,
                Phaser.Easing.Cubic.InOut,
                true,
                0,
                -1,
                true
            );
        }

        function wrapMethod(sprite, name, callback, before) {
            const original = sprite[name];
            if (typeof original !== "function" || original.__ttcMineEffectsWrapped) {
                return;
            }

            const wrapped = function () {
                if (before) {
                    callback.apply(this, arguments);
                }
                const result = original.apply(this, arguments);
                if (!before) {
                    callback.apply(this, arguments);
                }
                return result;
            };
            wrapped.__ttcMineEffectsWrapped = true;
            sprite[name] = wrapped;
        }

        function installMineEffects(sprite) {
            if (!isMine(sprite) || typeof sprite.addChild !== "function") {
                return;
            }

            if (sprite.__ttcMineEffectsWrapped) {
                return;
            }
            sprite.__ttcMineEffectsWrapped = true;
            status.mineSpritesDetected += 1;

            const glowFrames = resolveGlowFrames(sprite);
            sprite.glow = makeGlow(sprite, sprite.glow, glowFrames.active, 0xffffff, glowFrames.key);
            sprite.glowTripped = makeGlow(
                sprite,
                sprite.glowTripped,
                glowFrames.tripped,
                glowFrames.tripped === glowFrames.active ? 0xff4040 : 0xffffff,
                glowFrames.key
            );

            wrapMethod(sprite, "activate", function () {
                showGlow(this, false);
            });
            wrapMethod(sprite, "trip", function () {
                showGlow(this, true);
            });
            wrapMethod(sprite, "spawn", function (x, y, trapId, playerId, activated, tripped) {
                if (tripped) {
                    showGlow(this, true);
                } else if (activated) {
                    showGlow(this, false);
                } else {
                    stopGlow(this);
                }
            });
            wrapMethod(sprite, "remove", function () {
                stopGlow(this);
            }, true);
            wrapMethod(sprite, "retire", function () {
                stopGlow(this);
            }, true);
        }

        function wrapPrototypeMethod(name, after) {
            const original = spritePrototype[name];
            if (typeof original !== "function" || original.__ttcMineRuntimeWrapped) {
                return;
            }

            const wrapped = function () {
                const result = original.apply(this, arguments);
                after(this);
                return result;
            };
            wrapped.__ttcMineRuntimeWrapped = true;
            spritePrototype[name] = wrapped;
        }

        wrapPrototypeMethod("kill", installMineEffects);
        wrapPrototypeMethod("reset", installMineEffects);
        wrapPrototypeMethod("postUpdate", installMineEffects);

        const groupPrototype = Phaser.Group && Phaser.Group.prototype;
        if (groupPrototype && typeof groupPrototype.add === "function" && !groupPrototype.add.__ttcMineRuntimeWrapped) {
            const originalAdd = groupPrototype.add;
            const wrappedAdd = function () {
                const result = originalAdd.apply(this, arguments);
                installMineEffects(arguments[0]);
                return result;
            };
            wrappedAdd.__ttcMineRuntimeWrapped = true;
            groupPrototype.add = wrappedAdd;
        }
        })();
    }

    update() {
        // Check if exists or game is frozen.
        if (!this.exists || this.game.physics.arcade.isPaused) {
            return;
        }

        // Update position from game model.
        const trap = this.gameController.getTrap(this.trapId);
        if (trap) {
            this.x = UIUtils.mpx(trap.getX());
            this.y = UIUtils.mpx(trap.getY());

            const speedX = trap.getSpeedX();
            const speedY = trap.getSpeedY();

            if ((speedX * speedX) + (speedY * speedY) > 0) {
                this.rotation = Math.atan2(speedY, speedX) - (Math.PI * 0.5);
            }
        }
    }

    spawn(x, y, trapId, playerId, activated, tripped) {
        // Revive and place the sprite.
        this.reset(x, y);
        this.alpha = 1.0;

        // Turn off glow.
        this.glow.alpha = 0.0;
		this.glowTripped.alpha = 0.0;

        // Store trapId and playerId.
        this.trapId = trapId;
        this.playerId = playerId;

        // Send request for player details.
        Backend.getPlayerDetails(this.playerId, Caches.getPlayerDetailsCache())
            .then(result => {
                if (typeof result === "object") {
                    this.tint = result.getTurretColour().numericValue;
                } else {
                    this.tint = UIConstants.TANK_UNAVAILABLE_COLOUR.numericValue;
                }
            });

        // Set initial state.
        if (tripped) {
            this.glowTween = this.game.add.tween(this.glowTripped).to({ alpha: 1.0 }, 100, Phaser.Easing.Cubic.InOut, true, 0, -1, true);
        } else if (activated) {
            this.alpha = 0.0;
        }
    }

    activate() {
        this.activateSound.play();
        this.fadeTween = this.game.add.tween(this).to({ alpha: 0.0 }, 500, Phaser.Easing.Linear.None, true, 1000);
		this.glow.alpha = 0.0;
		this.glowTripped.alpha = 0.0;
        this.glowTween = this.game.add.tween(this.glow).to({ alpha: 1.0 }, 200, Phaser.Easing.Cubic.InOut, true, 0, -1, true);
    }

    trip() {
        if (this.glowTween) {
            this.glowTween.stop();
        }

        if (this.fadeTween) {
            this.fadeTween.stop();
        }

        this.activateSound.stop();

        this.tripSound.play();
        this.fadeTween = this.game.add.tween(this).to({ alpha: 1.0 }, 100, Phaser.Easing.Linear.None, true);
        this.glow.alpha = 0.0;
		this.glowTripped.alpha = 0.0;
        this.glowTween = this.game.add.tween(this.glowTripped).to({ alpha: 1.0 }, 100, Phaser.Easing.Cubic.InOut, true, 0, -1, true);
    }

    detonate() {
        this.detonateSound.play();
    }

    remove() {
        if (this.glowTween) {
            this.glowTween.stop();
        }
        if (this.fadeTween) {
            this.fadeTween.stop();
        }

        this.detonateSound.stop();

        // Kill the sprite.
        this.kill();
    }

    retire() {
        if (this.glowTween) {
            this.glowTween.stop();
        }
        if (this.fadeTween) {
            this.fadeTween.stop();
        }

        // Kill the sprite.
        this.kill();
    }
};
