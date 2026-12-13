# Routing

## Rule priority

1. An explicit tab profile (popup) always wins.
2. Domain rules — for tabs without an explicit profile.
3. LAN / localhost / private ranges / custom CIDRs always go direct.
4. Everything else goes direct.

## Domain rules

**Settings → Routing.**

- **Type:** exact (`example.com`), suffix (`example.com` and subdomains),
  wildcard (`*.example.com`).
- **Action:** a specific profile, direct, block, fastest.

Rules apply to tabs without an explicit profile. The most specific rule wins
(exact > wildcard > suffix, then the longer pattern).

## LAN and custom ranges

- localhost, `.local`, `127/8`, `10/8`, `192.168/16`, `172.16–31`, `169.254`,
  `::1`, link-local always go direct.
- **Custom CIDR ranges** — one IPv4 range per line, e.g. `203.0.113.0/24`.
- The bypass can be disabled with the “Always connect to LAN…” checkbox.

## Kill switch

If Xray dies, an assigned tab is routed to a dead local port and **never falls
back to direct**. The error is visible in the popup and the console.

## Fastest (auto)

Picks the node with the lowest measured latency among available, non-disabled
nodes, preferring favourites. Recalculated after every ping.
