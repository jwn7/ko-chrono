import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // examples/는 실제 사용처럼 'ko-chrono'에서 import 한다. 테스트에서는 빌드 없이 src를 본다 (CI는 test 뒤에 build)
  resolve: { alias: { 'ko-chrono': fileURLToPath(new URL('./src/index.ts', import.meta.url)) } },
  test: {
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
