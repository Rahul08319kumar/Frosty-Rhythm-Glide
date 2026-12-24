import { RinkScene3D } from './scenes/RinkScene3D';
import { ytPlayables } from './ytPlayables';

async function waitForFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('48px "Lilita One"'),
        document.fonts.load('16px "Varela Round"'),
        document.fonts.ready,
      ]),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // Continue booting even if font readiness rejects
  }
}

async function boot(): Promise<void> {
  ytPlayables.installHealthHooks();
  try {
    await waitForFonts();
    const container = document.getElementById('game-container') ?? document.body;
    const game = new RinkScene3D(container);
    await game.init();
  } catch {
    ytPlayables.logError();
  }
}

void boot();
