/* Ponte mínima entre o LuaJIT (FFI do LÖVE) e o QuickJS-ng.
   Só strings entram e saem: o Lua chama nl_eval/nl_call e drena as filas do JS.
   Não há callbacks C->Lua (mais simples e seguro no aarch64). */
#include "quickjs.h"
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#define NL_API __declspec(dllexport)
#else
#define NL_API __attribute__((visibility("default")))
#endif
typedef struct { JSRuntime *rt; JSContext *ctx; char *out; size_t outlen; } NL;

/* Guarda a saída até a próxima chamada. Erros começam com o byte 0x01. */
static const char *keep(NL *n, const char *s, size_t len, int err) {
  free(n->out); n->out = malloc(len + 2); n->outlen = len + (err ? 1 : 0);
  if (err) { n->out[0] = 1; memcpy(n->out + 1, s, len); n->out[len + 1] = 0; }
  else { memcpy(n->out, s, len); n->out[len] = 0; }
  return n->out;
}
static const char *val_out(NL *n, JSValue v) {
  JSContext *c = n->ctx;
  if (JS_IsException(v)) {
    JSValue e = JS_GetException(c);
    size_t l1 = 0, l2 = 0; const char *m = JS_ToCStringLen(c, &l1, e);
    JSValue st = JS_IsObject(e) ? JS_GetPropertyStr(c, e, "stack") : JS_UNDEFINED;
    const char *s = (JS_IsUndefined(st) || JS_IsNull(st)) ? NULL : JS_ToCStringLen(c, &l2, st);
    char *buf = malloc(l1 + l2 + 4); size_t k = 0;
    if (m) { memcpy(buf, m, l1); k = l1; }
    if (s) { buf[k++] = '\n'; memcpy(buf + k, s, l2); k += l2; }
    const char *r = keep(n, buf, k, 1); free(buf);
    if (m) JS_FreeCString(c, m);
    if (s) JS_FreeCString(c, s);
    JS_FreeValue(c, st); JS_FreeValue(c, e); return r;
  }
  if (JS_IsUndefined(v) || JS_IsNull(v)) { JS_FreeValue(c, v); return keep(n, "", 0, 0); }
  size_t l = 0; const char *s = JS_ToCStringLen(c, &l, v);
  const char *r = s ? keep(n, s, l, 0) : keep(n, "", 0, 0);
  if (s) JS_FreeCString(c, s);
  JS_FreeValue(c, v); return r;
}
NL_API NL *nl_new(size_t stack) {
  NL *n = calloc(1, sizeof(NL)); n->rt = JS_NewRuntime();
  JS_SetMaxStackSize(n->rt, stack ? stack : 4 * 1024 * 1024);
  n->ctx = JS_NewContext(n->rt); return n;
}
NL_API void nl_free(NL *n) { if (!n) return; JS_FreeContext(n->ctx); JS_FreeRuntime(n->rt); free(n->out); free(n); }
NL_API size_t nl_outlen(NL *n) { return n->outlen; }
NL_API const char *nl_eval(NL *n, const char *src, size_t len, const char *name) {
  return val_out(n, JS_Eval(n->ctx, src, len, name, JS_EVAL_TYPE_GLOBAL));
}
/* Compila para bytecode (feito no PC pelo make-love) e devolve os bytes em out/outlen. */
NL_API const char *nl_compile(NL *n, const char *src, size_t len, const char *name) {
  JSValue f = JS_Eval(n->ctx, src, len, name, JS_EVAL_TYPE_GLOBAL | JS_EVAL_FLAG_COMPILE_ONLY);
  if (JS_IsException(f)) return val_out(n, f);
  size_t bl = 0; uint8_t *b = JS_WriteObject(n->ctx, &bl, f, JS_WRITE_OBJ_BYTECODE);
  JS_FreeValue(n->ctx, f);
  if (!b) return val_out(n, JS_EXCEPTION);
  free(n->out); n->out = malloc(bl + 1); memcpy(n->out, b, bl); n->out[bl] = 0; n->outlen = bl;
  js_free(n->ctx, b); return n->out;
}
NL_API const char *nl_run_bc(NL *n, const uint8_t *b, size_t len) {
  JSValue f = JS_ReadObject(n->ctx, b, len, JS_READ_OBJ_BYTECODE);
  if (JS_IsException(f)) return val_out(n, f);
  return val_out(n, JS_EvalFunction(n->ctx, f));
}
/* Chama globalThis[fn](arg) com uma string e devolve a string de retorno. */
NL_API const char *nl_call(NL *n, const char *fn, const char *arg, size_t len) {
  JSContext *c = n->ctx; JSValue g = JS_GetGlobalObject(c), f = JS_GetPropertyStr(c, g, fn);
  JSValue a = JS_NewStringLen(c, arg, len), r = JS_Call(c, f, g, 1, &a);
  JS_FreeValue(c, a); JS_FreeValue(c, f); JS_FreeValue(c, g); return val_out(n, r);
}
/* Roda as promessas pendentes; devolve "" ou o erro da última que falhou. */
NL_API const char *nl_jobs(NL *n) {
  JSContext *c; int r, bad = 0;
  for (int i = 0; i < 100000 && (r = JS_ExecutePendingJob(n->rt, &c)) != 0; i++)
    if (r < 0) { val_out(n, JS_EXCEPTION); bad = 1; }
  return bad ? n->out : keep(n, "", 0, 0);
}
NL_API void nl_gc(NL *n) { JS_RunGC(n->rt); }
