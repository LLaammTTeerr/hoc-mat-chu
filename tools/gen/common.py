"""Shared helpers for the deck generators."""
import re
import unicodedata

TONES = {"a": "āáǎàa", "e": "ēéěèe", "i": "īíǐìi", "o": "ōóǒòo", "u": "ūúǔùu", "ü": "ǖǘǚǜü"}
WEAK = re.compile(
    r"^(\(?(old|archaic|Japanese|erroneous|Korean|ancient|obscure)\)? )?variant of|^surname |^used in |^\(used in|^see |^see also |"
    r"^abbr\. for|^Kangxi radical|^CL:|^\(bound form\) used in|^old variant|^same as |^erhua variant|^unofficial variant|^component in Chinese",
    re.I,
)


def is_han(ch):
    return unicodedata.name(ch, "").startswith("CJK ")


def mark(syllable):
    """shan1 -> shān, nu:3 -> nǚ, ren5 -> ren"""
    m = re.fullmatch(r"([a-zü:]+)([1-5])", syllable.lower().replace("u:", "ü"))
    if not m:
        return syllable
    body, tone = m.group(1), int(m.group(2))
    for v in ("a", "e"):
        if v in body:
            return body.replace(v, TONES[v][tone - 1], 1)
    if "ou" in body:
        return body.replace("o", TONES["o"][tone - 1], 1)
    for i in range(len(body) - 1, -1, -1):
        if body[i] in TONES:
            return body[:i] + TONES[body[i]][tone - 1] + body[i + 1:]
    return body


def marked(pinyin):
    return "".join(mark(s) for s in pinyin.split())


def read_cedict(path):
    """Yield (trad, simp, pinyin, [senses]) for every entry."""
    for line in open(path, encoding="utf-8"):
        m = re.match(r"(\S+) (\S+) \[([^\]]*)\] /(.*)/\s*$", line)
        if m:
            trad, simp, pinyin, defs = m.groups()
            yield trad, simp, pinyin, defs.split("/")


def real_senses(senses):
    return [s for s in senses if not WEAK.search(s)]


def toneless(syllable):
    return re.sub(r"[1-5]$", "", syllable.lower())
