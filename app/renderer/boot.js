(function () {
  const params = new URLSearchParams(location.search);
  if (params.has('bg')) document.body.classList.add('bg');
  const native = window.dugguHost;               // present inside the Electron app
  const canvas = document.getElementById('c');
  const bark = new Audio('../assets/bark.wav');
  bark.volume = 0.6;

  const host = {
    setInteractive: (v) => native && native.setInteractive(v),
    playBark: () => { try { bark.currentTime = 0; bark.play(); } catch (e) {} },
  };

  const pet = new Duggu({ canvas, host, base: '../assets/', size: parseFloat(params.get('size')) || 0.13, sound: params.has('sound') });
  window.__pet = pet;

  async function boot() {
    if (native) {
      const s = await native.getSettings();
      pet.size = s.sizeValue; pet.sound = s.sound;
    }
    await pet.start();
  }
  boot();

  window.addEventListener('resize', () => pet.resize());
  window.addEventListener('mousemove', (e) => pet.pointer(e.clientX, e.clientY));
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0 && pet.hit(e.clientX, e.clientY)) pet.poke();
    else if (!native && e.button === 0) pet.call(e.clientX);      // browser preview: any click = a call
  });
  canvas.addEventListener('dblclick', (e) => { if (pet.hit(e.clientX, e.clientY)) pet.bark(); });

  if (native) {
    native.onCall(({ x, y }) => { if (pet.hit(x, y)) pet.poke(); else pet.call(x); });
    native.onSettings((s) => {
      pet.sound = s.sound;
      pet.size = s.sizeValue;
      pet.resize();
      pet.x = pet.clampX(pet.x);
    });
    native.onCommand((c) => {
      if (c === 'bark') pet.bark();
      else if (c === 'hi') pet.poke();
      else if (c === 'nap') pet.nap();
    });
  }
})();
