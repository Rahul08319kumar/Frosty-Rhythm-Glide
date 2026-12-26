import { RinkScene3D } from './scenes/RinkScene3D';
import { ytPlayables } from './ytPlayables';

function triggerFontLoad(): void {
  if (!('fonts' in document)) return;
  try {
    void Promise.all([
      document.fonts.load('48px "Lilita One"'),
      document.fonts.load('16px "Varela Round"'),
    ]).catch(() => {
      // Fonts will swap in gracefully when ready
    });
  } catch {
    // Ignore unsupported font API errors
  }
}

async function boot(): Promise<void> {
  ytPlayables.installHealthHooks();
  triggerFontLoad();
  try {
    const container = document.getElementById('game-container') ?? document.body;
    const game = new RinkScene3D(container);
    await game.init();
  } catch {
    ytPlayables.logError();
  }
}

void boot();
