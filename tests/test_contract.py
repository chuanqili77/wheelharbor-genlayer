import json
from pathlib import Path
import types
import unittest


class UserError(Exception):
    pass


def load(name):
    sdk = types.SimpleNamespace(
        Contract=object,
        vm=types.SimpleNamespace(UserError=UserError),
        public=types.SimpleNamespace(view=lambda f: f, write=lambda f: f),
        message=types.SimpleNamespace(sender_address="owner"),
        eq_principle=types.SimpleNamespace(strict_eq=lambda f: f()),
        nondet=types.SimpleNamespace(web=types.SimpleNamespace(get=None)),
    )
    ns = dict(gl=sdk, Address=str, TreeMap=dict, u256=int)
    text = (Path(__file__).parents[1] / ("contracts/" + name + ".py")).read_text()
    exec(compile(text.replace("from genlayer import *", ""), name, "exec"), ns)
    return ns, sdk


class Fleet(unittest.TestCase):
    def setUp(self):
        ns, self.gl = load("wheelharbor")
        self.contract = ns["WheelHarbor"]()
        self.contract.records = {}
        self.data = {"info": {"name": "tool", "version": "1.0.0"}, "urls": []}
        for target in ns["PLATFORMS"]:
            name = "tool-1.0.0-cp312-cp312-" + target + ".whl"
            self.data["urls"].append(dict(packagetype="bdist_wheel", filename=name, yanked=False,
                url="https://files.pythonhosted.org/" + name, digests={"sha256": "a"*64}))
        self.gl.nondet.web.get = lambda url: types.SimpleNamespace(status=200, body=json.dumps(self.data))

    def inspect(self):
        self.contract.inspect("tool", "1.0.0", "cp312", "review")
        return json.loads(self.contract.get(1))["status"]

    def test_withdrawal(self):
        self.assertEqual(self.inspect(), "REVIEW")
        self.data["urls"][1]["yanked"] = True
        self.gl.message.sender_address = "review"
        self.contract.approve(1)
        self.assertEqual(json.loads(self.contract.get(1))["status"], "DRIFT")
        with self.assertRaises(UserError):
            self.contract.approve(1)

    def test_roles(self):
        self.inspect()
        with self.assertRaises(UserError):
            self.contract.approve(1)
        self.gl.message.sender_address = "review"
        self.contract.approve(1)
        self.assertEqual(json.loads(self.contract.get(1))["status"], "PINNED")

    def test_digest_and_duplicates(self):
        self.data["urls"].append(self.data["urls"][0])
        with self.assertRaises(UserError):
            self.inspect()
        self.data["urls"].pop()
        self.data["urls"][0]["digests"]["sha256"] = "f"
        with self.assertRaises(UserError):
            self.inspect()
        self.assertEqual(self.contract.size(), 0)

    def test_incomplete(self):
        self.data["urls"][0]["yanked"] = True
        self.assertEqual(self.inspect(), "BLOCKED")

    def test_network(self):
        self.gl.nondet.web.get = lambda url: types.SimpleNamespace(status=503)
        with self.assertRaises(UserError):
            self.inspect()
        self.assertEqual(self.contract.size(), 0)

    def test_disagreement(self):
        def fail(f):
            raise RuntimeError("No agreement")
        self.gl.eq_principle.strict_eq = fail
        with self.assertRaises(RuntimeError):
            self.inspect()
        self.assertEqual(self.contract.size(), 0)
