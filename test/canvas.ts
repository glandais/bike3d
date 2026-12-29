/** The texts and the tread are drawn on canvases, which Node.js has not */
const context: object = new Proxy(
  {},
  {
    get: (_, key) =>
      key === "measureText"
        ? () => ({ width: 100 })
        : key === "createImageData" || key === "getImageData"
          ? (...size: number[]) => {
              const [width, height] = size.slice(-2);
              return {
                width,
                height,
                data: new Uint8Array(4 * width * height),
              };
            }
          : () => context,
    set: () => true,
  },
);
export const canvases = () =>
  Object.assign(globalThis, {
    Path2D: class {
      constructor() {
        return context;
      }
    },
    document: {
      createElement: () => ({ width: 1, height: 1, getContext: () => context }),
    },
  });
