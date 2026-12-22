import { mergeConfig } from 'vite';
import base from '../vite.config';

// Several people edit at once; pages reload on request rather than hot-swapping half-written modules.
export default mergeConfig(base, { server: { hmr: false } });
