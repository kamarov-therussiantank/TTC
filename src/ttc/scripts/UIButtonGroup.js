window.UIButtonGroup = class UIButtonGroup extends Phaser.Group {
    constructor(game, x, y, type, size, text, pressedFunction, context, minWidth, keyboardShortcut) {
        // Call super.
        super(game, null);
        this.x = x;
        this.y = y;

        this.type = type;
        this.size = size;
        this.text = text;
        this.pressedFunction = pressedFunction;
        this.context = context;
        this.minWidth = minWidth || 0;
        this.keyboardShortcut = keyboardShortcut || false;

        this.isInputEnabled = true;
        this.isEnabled = true;

        // Tweens (declared before setSize so hover handlers can safely read them).
        this.removeTween = null;
        this.spawnTween = null;
        this.idleTween = null;
        this.hoverTween = null;

        // Setup the correct size buttons.
        this.setSize(this.size);

        // Hide active and disabled button.
        this.enable();

        this.scale.set(0.0, 0.0);
        this.exists = false;
        this.visible = false;
    }

    static {
        (function installButtonGroupRuntimeHook() {
        const Phaser = window.Phaser;
        const NineSlice = window.PhaserNineSlice && window.PhaserNineSlice.NineSlice;
        const status = window.__TTC_UI_HOOKS__ || (window.__TTC_UI_HOOKS__ = {});
        if (!Phaser || !Phaser.Group || !NineSlice) {
            const retries = status.buttonHookRetries || 0;
            if (retries < 50) {
                status.buttonHookRetries = retries + 1;
                window.setTimeout(installButtonGroupRuntimeHook, 100);
                return;
            }
            console.error("TTC button animations were not installed: Phaser.Group/NineSlice is unavailable.");
            return;
        }

        const groupPrototype = Phaser.Group.prototype;
        if (groupPrototype.__ttcButtonRuntimeHookInstalled) {
            status.buttonHookInstalled = true;
            return;
        }
        groupPrototype.__ttcButtonRuntimeHookInstalled = true;
        status.buttonHookInstalled = true;
        status.buttonHookRetries = 0;
        status.buttonGroupsDetected = status.buttonGroupsDetected || 0;
        console.info("TTC button runtime hook installed.");

        function stopTween(group, name) {
            if (group[name] && typeof group[name].stop === "function") {
                group[name].stop();
            }
            group[name] = null;
        }

        function startIdleAnimation(group) {
            if (group.__ttcHovering || group.__ttcIdleTween || !group.exists || !group.visible) {
                return;
            }

            group.angle = 0;
            const angle = 2.0 + (Math.random() * -4.0);
            group.__ttcIdleTween = group.game.add.tween(group).to(
                { angle: angle },
                1600,
                Phaser.Easing.Sinusoidal.InOut,
                true,
                0,
                -1,
                true
            );
        }

        function stopIdleAnimation(group) {
            stopTween(group, "__ttcIdleTween");
            group.rotation = 0;
        }

        function attachButtonPart(group, child) {
            if (child instanceof Phaser.Text || (typeof child.setText === "function" && "fill" in child)) {
                child.fill = "#000";
                child.dirty = true;
            }

            const isNineSlice = child instanceof NineSlice || (typeof child.resize === "function" && child.events);
            if (isNineSlice && child.events && !child.__ttcButtonHoverEventsAttached) {
                child.__ttcButtonHoverEventsAttached = true;
                child.events.onInputOver.add(group.__ttcOnHoverOver, group);
                child.events.onInputOut.add(group.__ttcOnHoverOut, group);
            }
        }

        function installButtonGroup(group) {
            if (!group || !Array.isArray(group.children) || group.__ttcButtonAnimationsInstalled) {
                return;
            }
            if (group.__ttcButtonScannedChildren === group.children.length) {
                return;
            }
            group.__ttcButtonScannedChildren = group.children.length;

            const slices = group.children.filter(child =>
                child instanceof NineSlice || (typeof child.resize === "function" && child.events)
            );
            const texts = group.children.filter(child =>
                child instanceof Phaser.Text || (typeof child.setText === "function" && "fill" in child)
            );
            if (slices.length < 2 || texts.length === 0) {
                group.__ttcButtonScanComplete = true;
                return;
            }

            group.__ttcButtonAnimationsInstalled = true;
            status.buttonGroupsDetected += 1;
            group.__ttcBaseScaleX = group.scale.x || 1.0;
            group.__ttcBaseScaleY = group.scale.y || 1.0;

            function onHoverOver() {
                if (group.isEnabled === false || group.isInputEnabled === false) {
                    return;
                }

                group.__ttcHovering = true;
                stopIdleAnimation(group);
                stopTween(group, "__ttcHoverTween");
                stopTween(group, "spawnTween");
                group.__ttcHoverTween = group.game.add.tween(group.scale).to(
                    { x: group.__ttcBaseScaleX * 1.08, y: group.__ttcBaseScaleY * 1.08 },
                    120,
                    Phaser.Easing.Quadratic.Out,
                    true
                );
            }

            function onHoverOut() {
                if (group.isEnabled === false || group.isInputEnabled === false) {
                    return;
                }

                stopTween(group, "__ttcHoverTween");
                group.__ttcHoverTween = group.game.add.tween(group.scale).to(
                    { x: group.__ttcBaseScaleX, y: group.__ttcBaseScaleY },
                    120,
                    Phaser.Easing.Quadratic.Out,
                    true
                );
                group.__ttcHoverTween.onComplete.add(() => {
                    group.__ttcHoverTween = null;
                    group.__ttcHovering = false;
                    startIdleAnimation(group);
                }, group);
            }

            group.__ttcOnHoverOver = onHoverOver;
            group.__ttcOnHoverOut = onHoverOut;
            group.children.forEach(child => attachButtonPart(group, child));

            ["spawn", "remove", "retire", "disable", "enable"].forEach(name => {
                const original = group[name];
                if (typeof original !== "function" || original.__ttcButtonAnimationWrapped) {
                    return;
                }

                const wrapped = function () {
                    if (name !== "spawn" && name !== "enable") {
                        stopIdleAnimation(this);
                        stopTween(this, "__ttcHoverTween");
                        this.__ttcHovering = false;
                        if (this.scale && typeof this.scale.set === "function") {
                            this.scale.set(this.__ttcBaseScaleX, this.__ttcBaseScaleY);
                        }
                    }
                    const result = original.apply(this, arguments);
                    if (name === "spawn") {
                        this.__ttcBaseScaleX = this.scale.x || this.__ttcBaseScaleX;
                        this.__ttcBaseScaleY = this.scale.y || this.__ttcBaseScaleY;
                        startIdleAnimation(this);
                    } else if (name === "enable") {
                        window.setTimeout(() => startIdleAnimation(this), 0);
                    }
                    return result;
                };
                wrapped.__ttcButtonAnimationWrapped = true;
                group[name] = wrapped;
            });

            window.setTimeout(() => startIdleAnimation(group), 0);
        }

        const originalAdd = groupPrototype.add;
        groupPrototype.add = function () {
            const result = originalAdd.apply(this, arguments);
            if (this.__ttcButtonAnimationsInstalled) {
                attachButtonPart(this, arguments[0]);
            } else {
                this.__ttcButtonScannedChildren = -1;
                installButtonGroup(this);
            }
            return result;
        };

        const originalAddChild = groupPrototype.addChild;
        if (typeof originalAddChild === "function" && !originalAddChild.__ttcButtonRuntimeWrapped) {
            const wrappedAddChild = function () {
                const result = originalAddChild.apply(this, arguments);
                if (this.__ttcButtonAnimationsInstalled) {
                    for (let i = 0; i < arguments.length; i++) {
                        attachButtonPart(this, arguments[i]);
                    }
                } else {
                    this.__ttcButtonScannedChildren = -1;
                    installButtonGroup(this);
                }
                return result;
            };
            wrappedAddChild.__ttcButtonRuntimeWrapped = true;
            groupPrototype.addChild = wrappedAddChild;
        }

        const originalPreUpdate = groupPrototype.preUpdate;
        if (typeof originalPreUpdate === "function") {
            groupPrototype.preUpdate = function () {
                installButtonGroup(this);
                return originalPreUpdate.apply(this, arguments);
            };
        }
        })();
    }

    spawn() {
        this.exists = true;
        this.visible = true;
        this.enable();

        const delay = 50 + (Math.random() * 200);

        if (this.removeTween) {
            this.removeTween.stop();
            this.removeTween = null;
        }
        this.spawnTween = this.game.add.tween(this.scale).to({ x: 1.0, y: 1.0 }, UIConstants.ELEMENT_POP_IN_TIME, Phaser.Easing.Back.Out, true, delay);
        this.spawnTween.onComplete.add(() => {
            this.spawnTween = null;
            this.startIdleAnimation();
        }, this);
    }

    startIdleAnimation() {
        if (this.idleTween) {
            return;
        }

        this.angle = 0;
        // Random wobble between -2 and 2 degrees.
        const angle = 2.0 + (Math.random() * -4.0);
        const duration = 1600;
        this.idleTween = this.game.add.tween(this).to({ angle: angle }, duration, Phaser.Easing.Sinusoidal.InOut, true, 0, -1, true);
    }

    stopIdleAnimation() {
        if (this.idleTween) {
            this.idleTween.stop();
            this.idleTween = null;
        }
        this.rotation = 0;
    }

    startHoverAnimation() {
        // Don't fight the pop-in or glide-out tweens.
        if (this.spawnTween) {
            this.spawnTween.stop();
            this.spawnTween = null;
        }
        if (this.hoverTween) {
            this.hoverTween.stop();
        }
        this.stopIdleAnimation();

        this.hoverTween = this.game.add.tween(this.scale).to({ x: 1.08, y: 1.08 }, 120, Phaser.Easing.Quadratic.Out, true);
    }

    stopHoverAnimation() {
        if (this.hoverTween) {
            this.hoverTween.stop();
        }

        this.hoverTween = this.game.add.tween(this.scale).to({ x: 1.0, y: 1.0 }, 120, Phaser.Easing.Quadratic.Out, true);
        this.hoverTween.onComplete.add(() => {
            this.hoverTween = null;
            // Only resume idling if the button is still alive and not being removed.
            if (this.exists && !this.removeTween) {
                this.startIdleAnimation();
            }
        }, this);
    }

    _stopAllTweens() {
        this.stopIdleAnimation();
        if (this.spawnTween) {
            this.spawnTween.stop();
            this.spawnTween = null;
        }
        if (this.hoverTween) {
            this.hoverTween.stop();
            this.hoverTween = null;
        }
    }

    _onHoverOver() {
        if (this.isEnabled && this.isInputEnabled) {
            this.startHoverAnimation();
        }
    }

    _onHoverOut() {
        if (this.isEnabled && this.isInputEnabled) {
            this.stopHoverAnimation();
        }
    }

    setMinWidth(minWidth) {
        this.minWidth = minWidth;

        this._updateSize();
    }

    setText(text) {
        this.text = text;

        this.buttonText.setText(text);

        this._updateSize();
    }

    setSize(size) {
        this.size = size;

        if (this.buttonSlice) {
            this.removeChild(this.buttonSlice);
            this.buttonSlice.destroy();
        }
        this.buttonSlice = this.addChild(new PhaserNineSlice.NineSlice(this.game, 0, 0, `button${this.type}${UIConstants.BUTTON_RESOLUTIONS[this.size]}`, null, 1, 1));
        this.buttonSlice.anchor.setTo(0.5, 0.5);

        if (this.buttonSliceActive) {
            this.removeChild(this.buttonSliceActive);
            this.buttonSliceActive.destroy();
        }
        this.buttonSliceActive = this.addChild(new PhaserNineSlice.NineSlice(this.game, 0, 0, `button${this.type}${UIConstants.BUTTON_RESOLUTIONS[this.size]}Active`, null, 1, 1));
        this.buttonSliceActive.anchor.setTo(0.5, 0.5);

        if (this.buttonSliceDisabled) {
            this.removeChild(this.buttonSliceDisabled);
            this.buttonSliceDisabled.destroy();
        }
        this.buttonSliceDisabled = this.addChild(new PhaserNineSlice.NineSlice(this.game, 0, 0, `button${UIConstants.BUTTON_RESOLUTIONS[this.size]}Disabled`, null, 1, 1));
        this.buttonSliceDisabled.anchor.setTo(0.5, 0.5);

        if (this.buttonText) {
            this.removeChild(this.buttonText);
            this.buttonText.destroy();
        }
        this.buttonText = this.addChild(new Phaser.Text(this.game, 0, 0, this.text, { font: `${UIConstants.BUTTON_FONT_SIZES[this.size]}px TankTrouble`, fill: "#000" }));
        this.buttonText.anchor.setTo(0.5, 0.5);

        this.buttonTextY = UIUtils.computeButtonTextY(this.size, UIConstants.BUTTON_FONT_BASELINE_FRACTION);
        this.buttonText.y = this.buttonTextY;

        this._updateSize();

        if (this.isInputEnabled) {
            this.buttonSlice.inputEnabled = true;
            this.buttonSlice.input.useHandCursor = true;
            this.buttonSliceActive.inputEnabled = true;
            this.buttonSliceActive.input.useHandCursor = true;
        } else {
            this.buttonSlice.inputEnabled = false;
            this.buttonSliceActive.inputEnabled = false;
        }

        // Hover listeners. Added unconditionally so they still work if input
        // was disabled when setSize ran and gets enabled later.
        this.buttonSlice.events.onInputOver.add(this._onHoverOver, this);
        this.buttonSlice.events.onInputOut.add(this._onHoverOut, this);
        this.buttonSliceActive.events.onInputOver.add(this._onHoverOver, this);
        this.buttonSliceActive.events.onInputOut.add(this._onHoverOut, this);

        if (this.isEnabled) {
            this.buttonSlice.revive();
            this.buttonSliceActive.kill();
            this.buttonSliceDisabled.kill();
        } else {
            this.buttonSlice.kill();
            this.buttonSliceActive.kill();
            this.buttonSliceDisabled.revive();
            this.buttonText.y = this.buttonTextY;
        }

        UIUtils.addButton(this.buttonSlice,
            self => {
                // Deactivate mouse pointer button click.
                self.game.input.mousePointer.leftButton.reset();

                self.buttonSlice.kill();
                self.buttonSliceActive.revive();
                self.buttonText.y = self.buttonTextY + UIConstants.BUTTON_ACTIVE_OFFSET;
            },
            self => {
                self.buttonSlice.revive();
                self.buttonSliceActive.kill();
                self.buttonText.y = self.buttonTextY;
            },
            self => {
                self.pressedFunction.call(self.context);
            },
            this
        );
    }

    enableInput() {
        this.isInputEnabled = true;

        this.buttonSlice.inputEnabled = true;
        this.buttonSlice.input.useHandCursor = true;
        this.buttonSliceActive.inputEnabled = true;
        this.buttonSliceActive.input.useHandCursor = true;
    }

    disableInput() {
        this.isInputEnabled = false;

        this.buttonSlice.inputEnabled = false;
        this.buttonSliceActive.inputEnabled = false;
    }

    enable() {
        this.isEnabled = true;

        this.enableInput();
        this.buttonSlice.revive();
        this.buttonSliceActive.kill();
        this.buttonSliceDisabled.kill();
    }

    disable() {
        this.isEnabled = false;

        // Drop any hover scale-up so a disabled button doesn't stay enlarged.
        if (this.hoverTween) {
            this.hoverTween.stop();
            this.hoverTween = null;
            if (this.exists && !this.removeTween) {
                this.scale.set(1.0, 1.0);
            }
        }

        this.disableInput();
        this.buttonSlice.kill();
        this.buttonSliceActive.kill();
        this.buttonSliceDisabled.revive();
        this.buttonText.y = this.buttonTextY;
    }

    _updateSize() {
        const width = Math.max(this.minWidth, this.buttonText.width + (2 * UIConstants.BUTTON_MARGINS[this.size])) + (2 * UIConstants.BUTTON_SHADOW_WIDTH);
        const height = UIConstants.BUTTON_HEIGHTS[this.size] + UIConstants.BUTTON_SHADOW_HEIGHT_TOP + UIConstants.BUTTON_SHADOW_HEIGHT_BOTTOM;
        this.buttonSlice.resize(width, height);
        this.buttonSliceActive.resize(width, height);
        this.buttonSliceDisabled.resize(width, height);
    }

    update() {
        if (!this.exists) {
            return;
        }

        if (this.isEnabled && this.isInputEnabled && this.keyboardShortcut) {
            if (this.keyboardShortcut.isDown) {
                this.keyboardShortcut.reset();
                this.pressedFunction.call(this.context);
            }
        }

        // Call super.
        super.update();
    }

    postUpdate() {
        if (!this.exists) {
            return;
        }

        // Call super.
        super.postUpdate();
    }

    remove() {
        this.disableInput();
        this._stopAllTweens();

        this.removeTween = this.game.add.tween(this.scale).to({ x: 0.0, y: 0.0 }, UIConstants.ELEMENT_GLIDE_OUT_TIME, Phaser.Easing.Linear.None, true);
        this.removeTween.onComplete.add(
            () => {
                // Kill the button.
                this.exists = false;
                this.visible = false;
            },
            this
        );
    }

    retire() {
        this._stopAllTweens();

        // Kill the button.
        this.exists = false;
        this.visible = false;
    }
};
