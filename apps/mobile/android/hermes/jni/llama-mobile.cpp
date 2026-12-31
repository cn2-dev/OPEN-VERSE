// OPEN-VERSE Mobile llama.cpp wrapper
// Thin C++ bridge between the React Native native module and llama.cpp.
// Compiled for Android NDK (arm64-v8a) and packaged in the APK.

#include <algorithm>
#include <cstdio>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

// Include llama.h from the llama.cpp source tree (built via CMake).
#include "llama.h"

namespace openverse {

static llama_context *g_ctx = nullptr;
static llama_model  *g_model = nullptr;
static std::mutex g_mutex;

namespace {

struct BatchDeleter {
    void operator()(llama_batch_ext *batch) const {
        if (batch) {
            llama_batch_ext_free(batch);
        }
    }
};

struct SamplerDeleter {
    void operator()(llama_sampler *sampler) const {
        if (sampler) {
            llama_sampler_free(sampler);
        }
    }
};

} // namespace

extern "C" {

/** Initialize llama with a GGUF model file.
 *  Returns 0 on success, nonzero on failure.
 */
int openverse_llama_init(const char *model_path, int n_threads, int n_ctx) {
    std::lock_guard<std::mutex> lock(g_mutex);

    if (g_ctx) {
        llama_free(g_ctx);
        g_ctx = nullptr;
    }
    if (g_model) {
        llama_model_free(g_model);
        g_model = nullptr;
    }

    llama_backend_init();

    llama_model_params model_params = llama_model_default_params();
    g_model = llama_model_load_from_file(model_path, model_params);
    if (!g_model) {
        fprintf(stderr, "[openverse] failed to load model: %s\n", model_path);
        return 1;
    }

    llama_context_params ctx_params = llama_context_default_params();
    ctx_params.n_ctx = n_ctx;
    ctx_params.n_threads = n_threads;
    ctx_params.n_threads_batch = n_threads;

    g_ctx = llama_init_from_model(g_model, ctx_params);
    if (!g_ctx) {
        fprintf(stderr, "[openverse] failed to create context\n");
        llama_model_free(g_model);
        g_model = nullptr;
        return 2;
    }

    return 0;
}

/** Run a completion. Writes result into `out` (caller-allocated).
 *  Returns number of tokens generated, or negative on error.
 */
int openverse_llama_complete(const char *prompt, char *out, int out_max, int max_tokens) {
    std::lock_guard<std::mutex> lock(g_mutex);

    if (!g_ctx || !g_model) return -1;
    if (!prompt || !out || out_max <= 0) return -2;

    const llama_vocab *vocab = llama_model_get_vocab(g_model);
    if (!vocab) return -2;

    llama_memory_clear(llama_get_memory(g_ctx), true);

    // Tokenize prompt. llama_tokenize returns a negative count of needed tokens
    // when the buffer is too small.
    const int prompt_len = static_cast<int>(std::strlen(prompt));
    std::vector<llama_token> tokens(std::max(prompt_len + 16, 32));
    int ntok = llama_tokenize(vocab, prompt, prompt_len, tokens.data(),
                              static_cast<int>(tokens.size()), true, true);
    if (ntok < 0) {
        tokens.resize(static_cast<size_t>(-ntok));
        ntok = llama_tokenize(vocab, prompt, prompt_len, tokens.data(),
                              static_cast<int>(tokens.size()), true, true);
        if (ntok < 0) return -3;
    }
    tokens.resize(static_cast<size_t>(ntok));
    if (tokens.empty()) return -3;

    // Keep the prompt within the context and batch capacity.
    const int max_prompt_tokens = static_cast<int>(
        std::min<uint32_t>(llama_n_ctx(g_ctx), llama_n_batch(g_ctx)));
    if (static_cast<int>(tokens.size()) > max_prompt_tokens) {
        tokens.resize(static_cast<size_t>(max_prompt_tokens));
    }

    std::unique_ptr<llama_batch_ext, BatchDeleter> batch(llama_batch_ext_init(g_ctx));
    if (!batch) return -4;

    // Decode the prompt, requesting logits only for its last token.
    for (int i = 0; i < static_cast<int>(tokens.size()); ++i) {
        const int idx = llama_batch_ext_add_token(batch.get(), 0, tokens[static_cast<size_t>(i)]);
        if (idx < 0) return -4;
        llama_pos pos = i;
        llama_batch_ext_set_pos(batch.get(), idx, &pos);
        llama_batch_ext_set_output_logits(batch.get(), idx, i == static_cast<int>(tokens.size()) - 1);
    }
    if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) return -4;

    std::unique_ptr<llama_sampler, SamplerDeleter> sampler(
        llama_sampler_chain_init(llama_sampler_chain_default_params()));
    if (!sampler) return -5;
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_greedy());

    int generated = 0;
    llama_pos next_pos = static_cast<llama_pos>(tokens.size());
    std::string result;

    while (generated < max_tokens) {
        const llama_token new_token = llama_sampler_sample(sampler.get(), g_ctx, -1);
        llama_sampler_accept(sampler.get(), new_token);
        if (llama_vocab_is_eog(vocab, new_token)) break;

        char buf[64];
        int n = llama_token_to_piece(vocab, new_token, buf, sizeof(buf), 0, false);
        if (n < 0) return -6;
        if (n > 0) {
            result.append(buf, static_cast<size_t>(n));
        }

        llama_batch_ext_clear(batch.get());
        const int idx = llama_batch_ext_add_token(batch.get(), 0, new_token);
        if (idx < 0) return -4;
        const llama_pos pos = next_pos++;
        llama_batch_ext_set_pos(batch.get(), idx, &pos);
        llama_batch_ext_set_output_logits(batch.get(), idx, true);
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) return -4;

        generated++;
    }

    int copy_len = static_cast<int>(result.size());
    if (copy_len >= out_max) copy_len = out_max - 1;
    std::memcpy(out, result.c_str(), static_cast<size_t>(copy_len));
    out[copy_len] = '\0';
    return generated;
}

/** Return true if a model is currently loaded. */
int openverse_llama_is_ready() {
    std::lock_guard<std::mutex> lock(g_mutex);
    return (g_ctx != nullptr) ? 1 : 0;
}

/** Free the loaded model and context. */
void openverse_llama_free() {
    std::lock_guard<std::mutex> lock(g_mutex);
    if (g_ctx) {
        llama_free(g_ctx);
        g_ctx = nullptr;
    }
    if (g_model) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
    llama_backend_free();
}

} // extern "C"
} // namespace openverse
