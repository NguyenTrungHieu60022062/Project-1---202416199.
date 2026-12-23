import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Gộp toàn bộ mã, kiểu dáng và phông chữ vào một tệp HTML để mở trực tiếp, không cần mạng.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
});
