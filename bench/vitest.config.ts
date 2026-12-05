import { defineConfig } from 'vitest/config';

// The benchmark is not part of `npm test`: it needs the generated libraries in bench/data
// (python3 bench/make_libraries.py) and takes a minute or two. Run with `npm run bench`.
export default defineConfig({
  test: {
    include: ['bench/**/*.bench-run.ts'],
    testTimeout: 30 * 60 * 1000,
  },
});
