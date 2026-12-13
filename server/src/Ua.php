<?php
/* ==========================================================================
   Lecture de l'agent utilisateur : navigateur, système, type d'appareil, robot.
   Volontairement grossier : on veut des familles (Chrome, Safari…), pas une empreinte.
   ========================================================================== */
declare(strict_types=1);

final class Ua
{
    /* Robots et outils automatiques connus */
    private const BOTS = '~bot\b|bot/|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link|'
        . 'whatsapp|telegram|discord|slack|skype|linkedinbot|twitterbot|pinterest|vkshare|'
        . 'headless|phantom|selenium|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptime|'
        . 'python|curl|wget|httpclient|okhttp|go-http|java/|libwww|axios|node-fetch|scrapy|ahrefs|semrush|mj12|petal|yandex|baidu|bytespider|gptbot|claudebot|ccbot|perplexity~i';

    /** @return array{browser:?string, browser_v:?int, os:?string, device:string, bot:?string} */
    public static function parse(string $ua, int $touchPoints = 0, int $screenW = 0): array
    {
        $out = ['browser' => null, 'browser_v' => null, 'os' => null, 'device' => 'desktop', 'bot' => null];
        if ($ua === '') { $out['bot'] = 'no-ua'; return $out; }
        if (preg_match(self::BOTS, $ua, $m)) $out['bot'] = strtolower(substr($m[0], 0, 24));

        // Système
        $out['os'] = match (true) {
            (bool)preg_match('~iPhone|iPod~', $ua) => 'iOS',
            (bool)preg_match('~iPad~', $ua) => 'iPadOS',
            (bool)preg_match('~Android~', $ua) => 'Android',
            (bool)preg_match('~Windows~', $ua) => 'Windows',
            (bool)preg_match('~CrOS~', $ua) => 'ChromeOS',
            (bool)preg_match('~Mac OS X|Macintosh~', $ua) => 'macOS',
            (bool)preg_match('~Linux~', $ua) => 'Linux',
            default => null,
        };

        // Navigateur (l'ordre compte : Edge et Opera se déclarent aussi « Chrome »)
        $rules = [
            // Navigateurs intégrés aux applications (lien ouvert depuis Instagram, Facebook, LinkedIn)
            'Instagram' => '~Instagram (\d+)~', 'Facebook' => '~FBAV/(\d+)~', 'LinkedIn' => '~LinkedInApp(?:/(\d+))?~',
            'Edge' => '~Edg(?:A|iOS)?/(\d+)~', 'Opera' => '~(?:OPR|Opera)/(\d+)~', 'Samsung' => '~SamsungBrowser/(\d+)~',
            'Firefox' => '~(?:Firefox|FxiOS)/(\d+)~', 'Chrome' => '~(?:Chrome|CriOS)/(\d+)~', 'Safari' => '~Version/(\d+).*Safari~',
        ];
        foreach ($rules as $name => $re) {
            if (preg_match($re, $ua, $m)) { $out['browser'] = $name; $out['browser_v'] = isset($m[1]) && $m[1] !== '' ? (int)$m[1] : null; break; }
        }

        // Appareil : un iPad récent se présente comme un Mac, on le reconnaît au tactile
        // La tablette d'abord : Safari sur iPad écrit aussi « Mobile » dans son agent
        $tablet = (bool)preg_match('~iPad|Tablet|Android(?!.*Mobile)|Silk|Kindle~', $ua)
            || ($out['os'] === 'macOS' && $touchPoints > 1);
        $mobile = !$tablet && (bool)preg_match('~Mobi|iPhone|iPod|Android.+Mobile|Windows Phone~', $ua);
        if ($tablet && $out['os'] === 'macOS') $out['os'] = 'iPadOS';
        $out['device'] = $mobile ? 'mobile' : ($tablet ? 'tablet' : 'desktop');
        if ($out['device'] === 'desktop' && $touchPoints > 1 && $screenW > 0 && $screenW < 600) $out['device'] = 'mobile';
        return $out;
    }

    /* Origine d'une visite d'après le domaine référent */
    public static function refKind(?string $host, string $selfHost): string
    {
        if ($host === null || $host === '') return 'direct';
        if ($host === $selfHost) return 'internal';
        if (preg_match('~(^|\.)(google|bing|duckduckgo|qwant|ecosia|yahoo|yandex|baidu|startpage|brave)\.~', $host)) return 'search';
        if (preg_match('~(^|\.)(linkedin|lnkd|twitter|x|t|facebook|instagram|reddit|youtube|github|discord|whatsapp|malt|welcometothejungle|indeed)\.~', $host)) return 'social';
        return 'other';
    }
}
