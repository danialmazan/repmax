# REPMAX — manual device QA

Automated tests cover the maths, interactions in Chromium and WebKit, layout, contrast, fonts and offline use in Chromium. These checks need real devices.

## Devices
- An iPhone with Safari, plus the app installed from Safari's "Add to Home Screen".
- An older or low-end Android phone with Chrome, plus the installed app.
- A desktop with a mouse wheel, and a laptop trackpad.

## Checklist
- [ ] **Dial, slow drag.** Each step can be selected one at a time, and the value never jumps by two.
- [ ] **Dial, fast flick.** 50 → 100 kg takes at most two flicks, and the dial always lands on a 0.25 kg step.
- [ ] **No page movement while dragging.** The page doesn't scroll, pull-to-refresh doesn't trigger, and no text gets selected.
- [ ] **Tapping the number.** It opens the numeric keypad (decimal for weight, digits for reps). Dragging never opens the keyboard.
- [ ] **Holding ±.** The value repeats and speeds up, and stops as soon as you lift your finger.
- [ ] **One-handed use.** The ± buttons and dials are comfortable to reach with your thumb.
- [ ] **Bright light.** In both themes the result and table numbers are easy to read under gym lighting.
- [ ] **Reduce motion.** With the system setting on, there are no flings or animations, and the dials still work.
- [ ] **Smooth on old phones.** With Chrome DevTools throttling the CPU 4×, a flick holds about 60 fps (Performance panel).
- [ ] **Install.** The app installs, opens standalone with the RM icon, and the icon looks right on Android (maskable) and on iOS.
- [ ] **Offline.** Open the app once, switch on airplane mode, close and reopen it. Everything works, including both languages.
- [ ] **Update.** After a redeploy, reopening the app shows "Nueva versión disponible". Tapping Actualizar reloads into the new version, and the values you entered are kept.
- [ ] **Landscape.** On a phone the dials and result sit side by side and nothing is cut off.
