import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Credits, share images and artwork only the Android app shows are not needed to play here. */
const optional = /(^|\/)(404\.html|sw\.js|\.nojekyll|README\.md|MODEL_CREDITS\.md)$|\.(zip|txt|mp4)$|^[a-z]+-pack\/|^fonts\/|^branding\/.*\.(png|jpg|webp)$|^media\/|^site\//;

/** Writes sw.js after the build, listing every file the game needs with one content version. */
export function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'windway-offline', apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir); },
    writeBundle() {
      const walk = (folder: string): string[] => readdirSync(folder).flatMap(name => {
        const path = join(folder, name);
        return statSync(path).isDirectory() ? walk(path) : [relative(out, path).replaceAll('\\', '/')];
      });
      const files = walk(out).filter(file => !optional.test(file)).sort();
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(readFileSync(join(out, file)));
      const template = readFileSync(resolve('tools/sw.template.js'), 'utf8');
      // The page itself is stored as "./" so any query string opens it offline.
      const list = ['./', ...files.filter(file => file !== 'index.html')];
      writeFileSync(join(out, 'sw.js'), template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('[/*FILES*/]', JSON.stringify(list)));
    },
  };
}
