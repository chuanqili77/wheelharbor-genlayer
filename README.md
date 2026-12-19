# WheelHarbor

[Open the release desk](https://chuanqili77.github.io/wheelharbor-genlayer/) · [Pinned example](https://chuanqili77.github.io/wheelharbor-genlayer/#2) · [Blocked example](https://chuanqili77.github.io/wheelharbor-genlayer/#1)

WheelHarbor helps a release engineer and a separate reviewer agree on a specific native Python package for three build targets. A successful install on one machine cannot establish that the other two have approved wheels. The output is a single-package pip requirements file containing only hashes both checks observed.

## Try it

1. Select a container or platform tile to see its filename and digest. Expand the signer details for full addresses and the [PyPI JSON API](https://docs.pypi.org/api/json/) record.
2. Compare manifest 1 (requests 2.32.3, universal wheel only) with manifest 2 (ujson 5.10.0, CPython 3.12). Use **Export lock** on the pinned release.
3. To create a manifest, connect a browser wallet and choose **Inspect release**. Enter a normalized package name, an x.y.z version, a CPython ABI and another wallet's address. Send the resulting URL to that reviewer.
4. The reviewer opens the manifest and signs **Recheck & pin**. If the selected artifacts changed, inspect a fresh release. The old record remains visible.

For a matching CPython 3.12 machine, the following command downloads one artifact without executing it. Check your own environment and dependencies separately.

```sh
python -m pip download --only-binary=:all: --no-deps --require-hashes -r ujson-cp312.txt
```

## Consensus and policy

Each validator independently reads the version-specific PyPI index. GenLayer strict equality covers the ordered filenames and SHA-256 values, including missing targets. Review reruns the observation against the same inputs. The index is the trust root. Consensus cannot detect a uniformly compromised registry. The contract reads published metadata, not binary contents.

| Observation | Result |
| --- | --- |
| Missing native build, including yanked files | BLOCKED |
| All three builds present | REVIEW |
| Same files at independent review | PINNED |
| Difference at review | DRIFT |

Exact accepted tags are win_amd64, macosx_11_0_arm64 and manylinux_2_17_x86_64, including a matching component in a compound platform tag. CPython 3.11–3.13 only. This intentionally narrow policy excludes abi3, build numbers, universal and source distributions. Missing tags do not imply that the project is broken. This is neither a dependency resolver nor a guarantee of runtime safety. A pinned snapshot never updates automatically.

A failed fetch, duplicate match, invalid digest or consensus disagreement cannot approve a release. Only the named reviewer can approve a pending ID once. Separate inspections are independent snapshots, including inspections of the same version.

## Verification

The [contract](contracts/wheelharbor.py) is deployed at `0x200692366f48e36525DB11812BCEFB24D4E8A606`. [Deployment transaction](https://explorer-studio-next.genlayer.com/tx/0xbee0eb05b6df1c019cc4651cd9e574399a800027d40b983b04c1aa33eb767898).

The [acceptance run](evidence/run.json) includes a blocked release, an unauthorized signature, a successful second observation and a replay attempt. The [browser run](evidence/browser.json) uses two signers on CPython 3.11.

## Build and reproduce

Use Node 24, Python 3.12 and uv. The app uses Stable Studionet only (61999, https://studio.genlayer.com/api). The wallet chooser listens for EIP-6963 announcements with an EIP-1193 fallback. One detected wallet goes straight to its connection request on click. With multiple wallets, choose a provider. The selected account and provider go to genlayer-js 2.0.0. Check the network and fee deposit in the confirmation. No test account controls ship in the web app.

```sh
npm ci
npm test
npm run build
npm run verify
uv tool run --from genvm-linter==0.11.0 genvm-lint check contracts/*.py
npm run dev
```

Tests use local substitutes for nondeterministic calls. Verification is read-only. It compares deployed source bytes, checks transaction targets and signing addresses, distinguishes successful execution from an agreed rollback, and reads latest-final state. See the [official lint output](evidence/lint.txt) and [verification transcript](evidence/verification.txt).

The browser exercise used a separate Chromium build with in-memory SDK signers in place of extensions. Form handlers, contract calls, consensus tracking and final reads used the live network. MetaMask and OKX extension signing and physical phones were not exercised. The application stores recent public receipt hashes locally and pending transaction details in session storage.

To reproduce the scripted deployment on a fresh instance, use a disposable checkout, move the existing evidence folder aside and create an empty evidence directory. Run `npm run deploy` once. It sends test transactions using temporary SDK accounts funded by the Studionet simulator. Private keys are never persisted. To point a separate build at that instance, copy its address into deployment.json. Keep the published deployment and evidence intact.

## Interface checks

Chromium was exercised at 1440 × 950 and 390 × 844 CSS pixels. These are simulated viewport sizes. A fresh page reads chain data before any wallet connection. Completed records are cached in memory for the current page. Pending records remain live. Studionet can rate-limit repeated reads. Let the retry finish before refreshing the page.

[Desktop](evidence/desktop.png) · [Narrow screen](evidence/mobile.png)
