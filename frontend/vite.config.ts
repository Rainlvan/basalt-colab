import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { viteSingleFile } from "vite-plugin-singlefile";

function normalizeHtmlLf(): Plugin {
  return {
    name: "normalize-html-lf",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        return html.replace(/\r\n/g, "\n");
      },
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === "asset" && item.fileName.endsWith(".html") && typeof item.source === "string") {
          item.source = item.source.replace(/\r\n/g, "\n");
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag === "selectedcontent",
        },
      },
    }),
    viteSingleFile({
      removeViteModuleLoader: true,
      outputFileName: "console.html",
    }),
    normalizeHtmlLf(),
  ],
  build: {
    target: "es2022",
    outDir: "../basalt_colab/web",
    emptyOutDir: false,
    cssMinify: true,
    minify: "esbuild",
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/_control": "http://127.0.0.1:18080",
      "/v1": "http://127.0.0.1:18080",
    },
  },
});
