<?php
/* ==========================================================================
   Double authentification par code à 6 chiffres (TOTP, RFC 6238 / RFC 4226)
   Compatible Google Authenticator, Aegis, 1Password, Bitwarden…
   ========================================================================== */
declare(strict_types=1);

final class Totp
{
    private const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    public const PERIOD = 30;
    public const DIGITS = 6;

    public static function newSecret(int $bytes = 20): string { return self::b32encode(random_bytes($bytes)); }

    public static function b32encode(string $bin): string
    {
        $bits = '';
        foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
        $out = '';
        foreach (str_split($bits, 5) as $chunk) $out .= self::B32[bindec(str_pad($chunk, 5, '0'))];
        return $out;
    }

    public static function b32decode(string $s): string
    {
        $s = strtoupper(preg_replace('/[\s=-]/', '', $s));
        $bits = '';
        foreach (str_split($s) as $c) {
            $i = strpos(self::B32, $c);
            if ($i === false) throw new InvalidArgumentException('base32 invalide');
            $bits .= str_pad(decbin($i), 5, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 8) as $byte) if (strlen($byte) === 8) $out .= chr(bindec($byte));
        return $out;
    }

    /** HOTP (RFC 4226) */
    public static function hotp(string $key, int $counter, int $digits = self::DIGITS, string $algo = 'sha1'): string
    {
        $h = hash_hmac($algo, pack('J', $counter), $key, true);
        $o = ord($h[strlen($h) - 1]) & 0x0f;
        $n = ((ord($h[$o]) & 0x7f) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
        return str_pad((string)($n % (10 ** $digits)), $digits, '0', STR_PAD_LEFT);
    }

    public static function at(string $secretB32, int $time): string
    {
        return self::hotp(self::b32decode($secretB32), intdiv($time, self::PERIOD));
    }

    /** Vérifie un code (± 1 période de tolérance). Renvoie le pas utilisé, ou null.
        $lastStep : dernier pas accepté — un code déjà utilisé est refusé (anti-rejeu). */
    public static function verify(string $secretB32, string $code, ?int $lastStep, ?int $time = null): ?int
    {
        if (!preg_match('/^\d{6}$/', $code)) return null;
        $key = self::b32decode($secretB32);
        $step = intdiv($time ?? time(), self::PERIOD);
        foreach ([0, -1, 1] as $d) {
            $s = $step + $d;
            if ($lastStep !== null && $s <= $lastStep) continue;
            if (hash_equals(self::hotp($key, $s), $code)) return $s;
        }
        return null;
    }

    public static function uri(string $secretB32, string $account, string $issuer): string
    {
        return 'otpauth://totp/' . rawurlencode($issuer . ':' . $account) . '?' . http_build_query(
            ['secret' => $secretB32, 'issuer' => $issuer, 'algorithm' => 'SHA1', 'digits' => self::DIGITS, 'period' => self::PERIOD], '', '&', PHP_QUERY_RFC3986);
    }
}
