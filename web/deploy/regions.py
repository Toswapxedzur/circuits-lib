"""Compile a coarse language hint for a direct (DNS-only) Caddy origin.

Use APNIC's public delegated statistics as input. Read on the server at
deploy time. No visitor address is ever sent to the registry.
"""
from ipaddress import collapse_addresses, ip_address, ip_network, summarize_address_range
import sys

groups = {4: [], 6: []}
regions = {'CN', 'HK', 'MO', 'TW'}
seen = set()
for line in sys.stdin:
    fields = line.rstrip().split('|')
    if len(fields) < 7 or fields[0] != 'apnic' or fields[1] not in regions:
        continue
    _, country, kind, start, size, _, status = fields[:7]
    if status not in ('allocated', 'assigned'):
        continue
    if kind == 'ipv4':
        a = ip_address(start)
        groups[4].extend(summarize_address_range(a, a + int(size) - 1))
    elif kind == 'ipv6':
        groups[6].append(ip_network(start + '/' + size))
    else:
        continue
    seen.add((country, kind))

if len(seen) != 8 or min(map(len, groups.values())) < 1000:
    sys.exit('Incomplete APNIC data')
networks = [str(n) for group in groups.values() for n in collapse_addresses(group)]
print('@chinese remote_ip', *networks)
