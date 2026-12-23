import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_EXPIRES_IN = "24h";

// No hard-coded fallback: a known default secret would let anyone forge admin tokens.
// server/index.ts already refuses to boot without JWT_SECRET; this guards other entry points.
function getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error("JWT_SECRET is not set");
    }
    return secret;
}

export async function hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
}

export function generateToken(payload: { userId: string; username: string; role: string }): string {
    return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN, algorithm: "HS256" });
}

export function verifyToken(token: string): any {
    try {
        return jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    } catch (error) {
        return null;
    }
}
