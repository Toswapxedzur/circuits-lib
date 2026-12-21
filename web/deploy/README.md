# Public CircuitsLib service

The direct DNS record for circuit.blopybox.net points to Caddy. Caddy terminates HTTPS and forwards the app, /api and /ws to the loopback-only Java service. Keep the default Caddy behavior that replaces incoming X-Forwarded-For with the peer address. Only enable `circuitslib.loopbackProxy` for this topology. Adding a CDN or another proxy requires reviewing both the regional matcher and the per-client quotas.

## Release

1. Build with JDK 21 using `./gradlew --max-workers=3 build :server:installDist`. In web run `npm ci`, `npm run build` and `npm test`.
2. Stage a new release under `/opt/circuitslib/releases`. Include the install distribution's lib directory, web/{dist,src,scripts,package.json,package-lock.json,tsconfig.json} and Node 22 for Linux x64 under runtime/node_modules/node-linux-x64. Install the locked web dependencies on the target using `npm ci --ignore-scripts` with that Node on PATH. The physics worker imports TypeScript at runtime. Verify checksums before switching.
3. Use a dedicated circuitslib system account. Keep releases root-owned and group-readable by circuitslib. The unit uses Java 21 on Debian amd64 with libjsig to chain JVM and ngspice signal handlers. Account and room data live under /var/lib/circuitslib/rooms, separate from releases. Preserve this directory through upgrades.
4. Verify the unit with systemd-analyze. Before switching, check for active simulations. Atomically replace /opt/circuitslib/current with a symlink to the new release. Install circuitslib.service under /etc/systemd/system, reload systemd and enable or restart just this service. To roll back, restore the previous link and unit and restart the service.
5. Verify HTTPS, the served script hashes, language selection, /api identity and `npm run parity -- wss://circuit.blopybox.net/ws` from web. Check the service restart count after the simulation run.

## Regional language hint

Generate the Caddy matcher from a fresh public APNIC allocation snapshot on the host when setting up or refreshing network ranges.

```sh
set -eo pipefail
curl -fsS https://ftp.apnic.net/stats/apnic/delegated-apnic-latest | python3 regions.py > regions.caddy
```

Install the successful output as /etc/caddy/circuitslib-regions.caddy. Import /etc/caddy/circuitslib.caddy once from the main Caddyfile. Keep a backup and validate the combined configuration as the Caddy service user before reloading. The only response from /language-region is a private, non-cacheable language code. Only the server needs the allocation table.
