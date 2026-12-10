/* The kanban app's client for Harmony's local runtime socket. Harmony owns
   agents: it lists runtimes, starts tasks for cards and records owner
   replies. It authenticates the caller by the socket peer's kernel
   credentials, so this client sends no token.

   One service request is the JSON {"method","path","body"}. The socket frame
   is a 4-byte big-endian metadata length, the metadata JSON
   {"version":1,"method","path","filename":"","size"} and then SIZE raw body
   bytes. The answer has the
   same shape: a length, {"code","error","size",...} and the body. The
   service replies {"code","error","body"}; code 0 means Harmony could not be
   reached. */

#include "services.h"
#include "zx/json.h"

#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <sys/un.h>
#include <unistd.h>

enum { HARMONY_LIMIT = 1024 * 1024, HARMONY_TIMEOUT_SECONDS = 5 };

static ZxValue field(ZxRuntime *r, ZxValue object, const char *key) {
  return zx_get(r, object, zx_utf8(r, key));
}

static ZxValue answer(ZxRuntime *r, double code, const char *error, const char *body,
                      size_t body_bytes) {
  ZxValue keys[] = {zx_utf8(r, "code"), zx_utf8(r, "error"), zx_utf8(r, "body")};
  ZxValue values[] = {zx_number(code), zx_utf8(r, error),
                      zx_utf8_bytes(r, body, body_bytes)};
  return zx_json_stringify(r, zx_object(r, keys, values, 3));
}

/* The runtime socket: XDG_RUNTIME_DIR/harmony/runtime.sock when it exists,
   otherwise the one in the Harmony config folder. */
static int socket_path(char *path, size_t capacity) {
  struct stat info;
  const char *runtime = getenv("XDG_RUNTIME_DIR");
  if (runtime && *runtime) {
    snprintf(path, capacity, "%s/harmony/runtime.sock", runtime);
    if (stat(path, &info) == 0 && S_ISSOCK(info.st_mode)) {
      return 0;
    }
  }
  const char *config = getenv("XDG_CONFIG_HOME");
  const char *home = getenv("HOME");
  if (config && *config) {
    snprintf(path, capacity, "%s/harmony/runtime.sock", config);
  } else if (home && *home) {
    snprintf(path, capacity, "%s/.config/harmony/runtime.sock", home);
  } else {
    return -1;
  }
  return stat(path, &info) == 0 && S_ISSOCK(info.st_mode) ? 0 : -1;
}

static int write_all(int fd, const char *data, size_t bytes) {
  while (bytes > 0) {
    ssize_t sent = write(fd, data, bytes);
    if (sent < 0 && errno == EINTR) {
      continue;
    }
    if (sent <= 0) {
      return -1;
    }
    data += sent;
    bytes -= (size_t)sent;
  }
  return 0;
}

static int read_all(int fd, char *data, size_t bytes) {
  while (bytes > 0) {
    ssize_t got = read(fd, data, bytes);
    if (got < 0 && errno == EINTR) {
      continue;
    }
    if (got <= 0) {
      return -1;
    }
    data += got;
    bytes -= (size_t)got;
  }
  return 0;
}

static int write_frame(int fd, const char *metadata, size_t metadata_bytes,
                       const char *body, size_t body_bytes) {
  unsigned char length[4] = {
      (unsigned char)(metadata_bytes >> 24), (unsigned char)(metadata_bytes >> 16),
      (unsigned char)(metadata_bytes >> 8), (unsigned char)metadata_bytes};
  if (write_all(fd, (const char *)length, 4) ||
      write_all(fd, metadata, metadata_bytes)) {
    return -1;
  }
  return body_bytes ? write_all(fd, body, body_bytes) : 0;
}

static int connect_harmony(void) {
  struct sockaddr_un address = {.sun_family = AF_UNIX};
  if (socket_path(address.sun_path, sizeof address.sun_path) != 0) {
    return -1;
  }
  int fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0);
  if (fd < 0) {
    return -1;
  }
  struct timeval timeout = {.tv_sec = HARMONY_TIMEOUT_SECONDS};
  setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, sizeof timeout);
  setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &timeout, sizeof timeout);
  if (connect(fd, (struct sockaddr *)&address, sizeof address) != 0) {
    close(fd);
    return -1;
  }
  return fd;
}

/* Reads one answer frame; on success *metadata and *body are malloc'd. */
static int read_answer(int fd, char **metadata, char **body, size_t *body_bytes) {
  unsigned char length[4];
  *metadata = NULL;
  *body = NULL;
  *body_bytes = 0;
  if (read_all(fd, (char *)length, 4)) {
    return -1;
  }
  size_t metadata_bytes = (size_t)length[0] << 24 | (size_t)length[1] << 16 |
                          (size_t)length[2] << 8 | (size_t)length[3];
  if (metadata_bytes == 0 || metadata_bytes > HARMONY_LIMIT) {
    return -1;
  }
  *metadata = malloc(metadata_bytes + 1);
  if (!*metadata || read_all(fd, *metadata, metadata_bytes)) {
    return -1;
  }
  (*metadata)[metadata_bytes] = 0;
  return 0;
}

static ZxValue request(ZxRuntime *r, void *context, ZxValue input) {
  (void)context;
  if (input.type != ZX_STRING || input.heap->length > HARMONY_LIMIT) {
    return answer(r, 0, "invalid request", "", 0);
  }
  ZxValue parsed = field(r, zx_json_parse(r, input, 1), "value");
  ZxValue method = field(r, parsed, "method");
  ZxValue path = field(r, parsed, "path");
  ZxValue body = field(r, parsed, "body");
  if (method.type != ZX_STRING || path.type != ZX_STRING || body.type != ZX_STRING) {
    return answer(r, 0, "invalid request", "", 0);
  }
  size_t body_bytes = 0;
  char *body_text = zx_to_utf8_bytes(r, body, &body_bytes);
  ZxValue meta_keys[] = {zx_utf8(r, "version"), zx_utf8(r, "method"),
                         zx_utf8(r, "path"), zx_utf8(r, "filename"),
                         zx_utf8(r, "size")};
  ZxValue meta_values[] = {zx_number(1), method, path, zx_utf8(r, ""),
                           zx_number((double)body_bytes)};
  size_t metadata_bytes = 0;
  char *metadata =
      zx_to_utf8_bytes(r, zx_json_stringify(r, zx_object(r, meta_keys, meta_values, 5)),
                       &metadata_bytes);
  int fd = connect_harmony();
  if (fd < 0) {
    free(metadata);
    free(body_text);
    return answer(r, 0, "Harmony is not available", "", 0);
  }
  char *reply_metadata = NULL;
  char *reply_body = NULL;
  size_t reply_bytes = 0;
  int failed = write_frame(fd, metadata, metadata_bytes, body_text, body_bytes) ||
               read_answer(fd, &reply_metadata, &reply_body, &reply_bytes);
  free(metadata);
  free(body_text);
  ZxValue result;
  if (failed) {
    result = answer(r, 0, "Harmony did not answer", "", 0);
  } else {
    ZxValue meta = field(r, zx_json_parse(r, zx_utf8(r, reply_metadata), 1), "value");
    ZxValue code = field(r, meta, "code");
    ZxValue error = field(r, meta, "error");
    ZxValue size = field(r, meta, "size");
    double expected = size.type == ZX_NUMBER ? size.number : 0;
    if (code.type != ZX_NUMBER || expected < 0 || expected > HARMONY_LIMIT) {
      result = answer(r, 0, "Harmony sent an invalid answer", "", 0);
    } else {
      reply_bytes = (size_t)expected;
      reply_body = malloc(reply_bytes + 1);
      if (!reply_body || read_all(fd, reply_body, reply_bytes)) {
        result = answer(r, 0, "Harmony did not answer", "", 0);
      } else {
        char *error_text = error.type == ZX_STRING ? zx_to_utf8(r, error) : NULL;
        result = answer(r, code.number, error_text ? error_text : "", reply_body,
                        reply_bytes);
        free(error_text);
      }
    }
  }
  free(reply_metadata);
  free(reply_body);
  close(fd);
  return result;
}

void zx_kanban_harmony_prepare(ZxRuntime *r, void *platform) {
  (void)platform;
  zx_register_service(r, "kanban-harmony", request, NULL, NULL);
}
