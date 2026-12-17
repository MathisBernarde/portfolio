<?php
/* ==========================================================================
   Réseau d'une adresse IP : son numéro (ASN), son nom et sa nature,
   depuis les tables DB-IP ASN Lite (CC BY 4.0).
   - isp     : opérateur grand public (Orange, Free, Comcast…) : ne dit rien de la personne
   - org     : réseau propre à une organisation (entreprise, administration…)
   - edu     : école, université, réseau de la recherche
   - hosting : hébergeur ou cloud (AWS, OVH…) : les robots en viennent presque tous
   - relay   : relais de confidentialité ou proxy d'entreprise (iCloud Private Relay, Cloudflare WARP, Zscaler…)
   L'adresse sert uniquement à cette recherche, elle n'est jamais enregistrée.
   ========================================================================== */
declare(strict_types=1);

final class Net
{
    public const KINDS = ['isp', 'org', 'edu', 'hosting', 'relay'];

    /** Hébergeurs et clouds (vérifiés dans la base DB-IP du 12/2026) */
    private const HOSTING = [
        16509, 14618, 8987, 38895, 7224,                       // Amazon (AWS)
        15169, 396982, 19527, 36040, 36384, 139070, 16550, 43515, // Google, Google Cloud
        8075, 8068, 8069, 12076,                               // Microsoft (Azure)
        32934, 63293,                                          // Meta (robots d'aperçu de Facebook et Instagram)
        31898,                                                 // Oracle Cloud
        16276, 35540,                                          // OVH
        24940, 213230, 212317,                                 // Hetzner
        14061, 63949, 20473, 51167, 40021, 141995, 12876, 8560, 47583, 202422, 199524, 210644, // DigitalOcean, Linode, Vultr, Contabo, Scaleway, IONOS, Hostinger, G-Core, Aeza
        45102, 37963, 132203, 45090, 136907,                   // Alibaba, Tencent, Huawei Cloud
        9009, 60068, 212238, 60781, 16265, 28753, 36352, 8100, 40676, 197540, 62240, 36007, 202053, 54290, // M247, Datacamp, Leaseweb, ColoCrossing, QuadraNet, Psychz, netcup, Clouvider, Kamatera, UpCloud, Hostwinds
        398324, 398705, 398722,                                // Censys (scanner)
        207990, 64286,                                         // HostRoyale (serveurs et proxys), LogicWeb (serveurs dédiés) : robots du 16/12/2026
    ];
    /** Relais : de vraies personnes derrière (Safari avec iCloud Private Relay, VPN d'entreprise) */
    private const RELAY = [13335, 209242, 36183, 20940, 16625, 54113, 62044, 53813, 22616, 55256];
    /** Opérateurs grand public les plus courants (le reste est reconnu à son nom) */
    private const ISP = [3215, 12322, 51207, 15557, 5410, 21502, 8228, 7922, 7018, 701, 3320, 5089, 2856, 3352, 6830, 12479, 1136, 33915, 6805, 3209, 20115, 22773, 7843];

    private const RE_EDU = '~universit|\bécole|\becole|school|college|collège|institut|academ|renater|\besilv|devinci|\bcnrs\b|\binria\b|\bedu\b|hochschule|polytech|forschungsnetz|\bsurf\b|\bjisc\b|research|education|\bgarr\b|rediris|\bfunet\b|nordunet|belnet|\bswitch\b~iu';
    private const RE_HOSTING = '~hosting|\bhost\b|\bcloud\b|server|data ?cent(er|re)|\bcolo|\bvps\b|dedicated|datacamp|\bm247\b|leaseweb|contabo|hetzner|\bovh|scaleway|digitalocean|linode|vultr|constant company|choopa|ionos|hostinger|g-core|aeza|alibaba|tencent|frantech|buyvm|psychz|quadranet|colocrossing|hostwinds|kamatera|upcloud|netcup|clouvider|censys|shodan~i';
    private const RE_ISP = '~telecom|télécom|telekom|mobile|mobilais|telefons|wireless|broadband|\bcable|communications|telef[oóô]nica|\binternet\b|telephone|videotron|\bmtn\b|ooredoo|cantv|brightspeed|\bte-as\b|vodafone|orange|\bfree\b|bouygues|\bsfr\b|comcast|verizon|at&t|charter|spectrum|t-mobile|telia|telenor|swisscom|proximus|\bkpn\b|ziggo|iliad|fastweb|movistar|airtel|reliance jio|rogers|telus|optus|telstra|virgin media|british telecommunications|\bsky\b|liberty global|\bisp\b|internet service|fibre|fiber|\bdsl\b|numericable|altice|tele2|elisa|bredband|lattelecom|chinanet|china unicom|china mobile|softbank|kddi|\btim\b|wind tre|\bbell\b|viettel|vnpt|\bclaro\b|\bntt\b|etisalat|itissalat|bharat sanchar|\bjcom\b|biglobe|\btdc\b|\brcn\b|comcel|uninet|powercomm|dacom|internet initiative|tm technology|telmex|telkom|indosat|pldt|turkcell|rostelecom|\bmts\b|beeline|megafon|kyivstar|\bupc\b|\bnetia\b|\ba1\b|magyar|cosmote|\bmeo\b|\bnos\b|\bdigi\b|totalplay|\bizzi\b|\bvivo\b|\bcox\b|frontier|centurylink|lumen|windstream|mediacom|optimum|starlink|spacex|hughes|viasat|\beir\b|\bvirgin\b|\bwind\b|\biliad\b|\bpost\b|hrvatski|telenet|\bnet ?cologne|versatel|1&1|kabel~iu';

    /** @return array{asn:int, org:string, kind:string}|null */
    public static function lookup(PDO $db, string $ip): ?array
    {
        $asn = self::asn($db, $ip);
        if ($asn === null) return null;
        $q = $db->prepare('SELECT n.name, o.kind, o.label FROM (SELECT ? asn) a LEFT JOIN asn_names n ON n.asn = a.asn LEFT JOIN net_overrides o ON o.asn = a.asn');
        $q->execute([$asn]);
        $r = $q->fetch() ?: [];
        $name = (string)($r['name'] ?? '');
        return [
            'asn' => $asn,
            'org' => mb_substr(($r['label'] ?? '') ?: (self::tidy($name) ?: 'AS' . $asn), 0, 80),
            'kind' => in_array($r['kind'] ?? null, self::KINDS, true) ? $r['kind'] : self::classify($asn, $name),
        ];
    }

    public static function asn(PDO $db, string $ip): ?int
    {
        $bin = @inet_pton($ip);
        if ($bin === false) return null;
        if (strlen($bin) === 4) {
            $n = unpack('N', $bin)[1];
            $q = $db->prepare('SELECT ip_start, asn FROM ip4_asn WHERE ip_end >= ? ORDER BY ip_end LIMIT 1');
            $q->execute([$n]);
            $r = $q->fetch();
            return $r && (int)$r['ip_start'] <= $n ? (int)$r['asn'] : null;
        }
        if (str_starts_with($bin, str_repeat("\0", 10) . "\xff\xff")) return self::asn($db, inet_ntop(substr($bin, 12)));
        $q = $db->prepare('SELECT ip_start, asn FROM ip6_asn WHERE ip_end >= ? ORDER BY ip_end LIMIT 1');
        $q->execute([$bin]);
        $r = $q->fetch();
        return $r && strcmp($r['ip_start'], $bin) <= 0 ? (int)$r['asn'] : null;
    }

    /** Nature d'un réseau d'après son numéro, puis son nom */
    public static function classify(int $asn, string $name): string
    {
        if (in_array($asn, self::RELAY, true)) return 'relay';
        if (in_array($asn, self::HOSTING, true)) return 'hosting';
        if (in_array($asn, self::ISP, true)) return 'isp';
        if (preg_match(self::RE_EDU, $name)) return 'edu';
        if (preg_match(self::RE_HOSTING, $name)) return 'hosting';
        if (preg_match(self::RE_ISP, $name)) return 'isp';
        return 'org';
    }

    /** « Amazon.com, Inc. » → « Amazon.com » ; « Societe Francaise Du Radiotelephone - SFR SA » → inchangé sauf la forme juridique */
    public static function tidy(string $name): string
    {
        $n = trim(preg_replace('/\s+/', ' ', $name) ?? '');
        for ($i = 0; $i < 2; $i++) {
            $n = trim(preg_replace('/[,\s]+(inc\.?|llc\.?|l\.l\.c\.|s\.a\.s\.?|s\.a\.u\.?|s\.a\.?|sa|sas|sasu|sarl|gmbh|ltd\.?|limited|corp\.?|corporation|b\.v\.?|bv|srl|s\.r\.l\.|plc|ag|s\.p\.a\.|spa|co\.?|company|oy|ab|as|a\/s|nv|se|pty)$/i', '', $n) ?? $n, " ,.-");
        }
        return $n;
    }
}
