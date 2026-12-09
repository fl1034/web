import { env } from "cloudflare:workers";

function hasher() {
  return env.PASSWORD_HASHERS.get(env.PASSWORD_HASHERS.newUniqueId());
}

export const hash = (password) => hasher().hash(password);
export const verify = (encoded, password) => hasher().verify(encoded, password);
