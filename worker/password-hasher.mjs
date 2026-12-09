import { DurableObject } from "cloudflare:workers";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { argon2id } from "@noble/hashes/argon2.js";

const encode = (bytes) =>
  Buffer.from(bytes).toString("base64").replace(/=+$/, "");
const format =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

export class PasswordHasher extends DurableObject {
  hash(password) {
    const salt = randomBytes(16);
    const result = argon2id(password, salt, {
      m: 19456,
      t: 2,
      p: 1,
      dkLen: 32,
    });
    return (
      "$argon2id$v=19$m=19456,t=2,p=1$" + encode(salt) + "$" + encode(result)
    );
  }

  verify(encoded, password) {
    const match = format.exec(encoded);
    if (!match) return false;
    const [, memory, time, lanes, salt, digest] = match;
    const expected = Buffer.from(digest, "base64");
    const m = Number(memory),
      t = Number(time),
      p = Number(lanes);
    if (
      m > 65536 ||
      t > 10 ||
      p > 8 ||
      p < 1 ||
      t < 1 ||
      m < 8 * p ||
      expected.length !== 32
    )
      return false;
    const result = argon2id(password, Buffer.from(salt, "base64"), {
      m,
      t,
      p,
      dkLen: expected.length,
    });
    return timingSafeEqual(expected, result);
  }
}
