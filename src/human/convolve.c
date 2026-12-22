// The one hot loop of the human model: a 3x3 convolution over an 8x8 board.
// Built by `npm run human:kernel` into convolveKernel.ts; see humanNet.ts.
#include <wasm_simd128.h>

// board: inputs * 100 floats, each channel a 10x10 square with a zero border.
// live: the channels that are not all zero. out: outputs * 64 floats.
__attribute__((export_name("convolve")))
void convolve(const float *board, const float *weights, const float *bias, const int *live,
              int live_count, int inputs, int outputs, float *out) {
  for (int o = 0; o < outputs; o++) {
    const float *kernels = weights + o * inputs * 9;
    v128_t sum[16];
    for (int i = 0; i < 16; i++) sum[i] = wasm_f32x4_splat(bias[o]);
    for (int l = 0; l < live_count; l++) {
      const float *k = kernels + live[l] * 9;
      const float *from = board + live[l] * 100;
      v128_t w[9];
      for (int i = 0; i < 9; i++) w[i] = wasm_f32x4_splat(k[i]);
      for (int half = 0; half < 16; half++) {
        const float *s = from + (half >> 1) * 10 + (half & 1) * 4;
        v128_t t = wasm_f32x4_mul(w[0], wasm_v128_load(s));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[1], wasm_v128_load(s + 1)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[2], wasm_v128_load(s + 2)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[3], wasm_v128_load(s + 10)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[4], wasm_v128_load(s + 11)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[5], wasm_v128_load(s + 12)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[6], wasm_v128_load(s + 20)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[7], wasm_v128_load(s + 21)));
        t = wasm_f32x4_add(t, wasm_f32x4_mul(w[8], wasm_v128_load(s + 22)));
        sum[half] = wasm_f32x4_add(sum[half], t);
      }
    }
    for (int i = 0; i < 16; i++) wasm_v128_store(out + o * 64 + i * 4, sum[i]);
  }
}
