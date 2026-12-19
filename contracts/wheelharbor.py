# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
"""Two-signature native wheel manifests for a fixed three-platform fleet."""
from genlayer import *
import json

PLATFORMS = ["win_amd64", "macosx_11_0_arm64", "manylinux_2_17_x86_64"]


def inspect_release(name: str, version: str, abi: str) -> list:
    response = gl.nondet.web.get("https://pypi.org/pypi/" + name + "/" + version + "/json")
    if response.status != 200:
        raise gl.vm.UserError("PyPI unavailable or unknown release")
    data = json.loads(response.body)
    info = data["info"]
    if info["name"].lower().replace("_", "-") != name or info["version"] != version:
        raise gl.vm.UserError("Release identity mismatch")
    if not isinstance(data["urls"], list) or not data["urls"]:
        raise gl.vm.UserError("Incomplete index")
    prefix = name.replace("-", "_") + "-" + version + "-" + abi + "-" + abi + "-"
    choices = []
    for target in PLATFORMS:
        matches = []
        for file in data["urls"]:
            filename = file["filename"]
            if file["packagetype"] != "bdist_wheel" or file["yanked"] is not False:
                continue
            if not filename.startswith(prefix) or not filename.endswith(".whl"):
                continue
            if target not in filename[len(prefix):-4].split("."):
                continue
            digest = file["digests"]["sha256"]
            if len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
                raise gl.vm.UserError("Invalid digest")
            if not file["url"].startswith("https://files.pythonhosted.org/") or not file["url"].endswith("/" + filename):
                raise gl.vm.UserError("Unexpected file origin")
            matches.append([filename, digest])
        if len(matches) > 1:
            raise gl.vm.UserError("Ambiguous native build")
        choices.append(matches[0] if matches else [])
    return choices


class WheelHarbor(gl.Contract):
    count: u256
    records: TreeMap[u256, str]

    def __init__(self):
        self.count = u256(0)

    @gl.public.view
    def size(self) -> int:
        return int(self.count)

    @gl.public.view
    def get(self, number: int) -> str:
        if not 1 <= number <= int(self.count):
            raise gl.vm.UserError("Unknown manifest")
        return self.records[u256(number)]

    @gl.public.write
    def inspect(self, name: str, version: str, abi: str, reviewer: str) -> None:
        if not 1 <= len(name) <= 60 or any(c not in "abcdefghijklmnopqrstuvwxyz0123456789-" for c in name) or name.strip("-") != name or "--" in name:
            raise gl.vm.UserError("Use a normalized package name")
        if len(version) > 24 or len(version.split(".")) != 3 or any(not n or not n.isascii() or not n.isdigit() for n in version.split(".")):
            raise gl.vm.UserError("Expected numeric x.y.z")
        if abi not in ["cp311", "cp312", "cp313"]:
            raise gl.vm.UserError("Unsupported ABI")
        signer = Address(reviewer)
        if signer == gl.message.sender_address or signer == Address("0x" + "0" * 40):
            raise gl.vm.UserError("Independent reviewer required")

        def observe():
            return inspect_release(name, version, abi)

        files = gl.eq_principle.strict_eq(observe)
        self.count = u256(int(self.count) + 1)
        self.records[self.count] = json.dumps({
            "id": int(self.count), "owner": str(gl.message.sender_address), "reviewer": str(signer),
            "name": name, "version": version, "abi": abi, "files": files,
            "status": "REVIEW" if all(files) else "BLOCKED"})

    @gl.public.write
    def approve(self, number: int) -> None:
        item = json.loads(self.get(number))
        if item["status"] != "REVIEW":
            raise gl.vm.UserError("Manifest is not pending")
        if Address(item["reviewer"]) != gl.message.sender_address:
            raise gl.vm.UserError("Reviewer only")
        name, version, abi = item["name"], item["version"], item["abi"]

        def recheck():
            return inspect_release(name, version, abi)

        current = gl.eq_principle.strict_eq(recheck)
        if current == item["files"]:
            item["status"] = "PINNED"
        else:
            item["status"] = "DRIFT"
            item["observed"] = current
        self.records[u256(number)] = json.dumps(item)
