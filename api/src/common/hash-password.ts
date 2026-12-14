import argon2 from 'argon2';

export async function hashPassword(plain: string): Promise<string> {
  return await argon2.hash(plain);
}

export async function verifyPassword(
  hashedPassword: string,
  plain: string,
): Promise<boolean> {
  return await argon2.verify(hashedPassword, plain);
}
