import json
import unittest
from copy_snapshot import plan,Stop

def encode(*records):
    return "\n".join(json.dumps(r) for r in records).encode()

class SnapshotTests(unittest.TestCase):
    def asset(self):
        return {"_id":"image-abc-20x20-png","_type":"sanity.imageAsset","size":7,"mimeType":"image/png","url":"https://cdn.sanity.io/images/zf9y0slv/production/abc-20x20.png"}
    def test_group_and_archive(self):
        a=self.asset()
        p={"_id":"post-1","_type":"post","mainImage":{"asset":{"_ref":a["_id"]}}}
        d={**p,"_id":"drafts.post-1","title":"Draft"}
        v={**p,"_id":"versions.release.post-1"}
        records,assets,groups,states,digest,size=plan(encode(a,p,d,v))
        self.assertEqual(len(records),4)
        self.assertEqual(len(groups),1)
        self.assertEqual(states["release_versions"],1)
        self.assertEqual(json.loads(groups["post-1"]["draft"])["title"],"Draft")
        self.assertEqual(size,7)
        self.assertEqual(plan(encode(v,d,p,a))[4],digest)
    def test_missing_asset_rejected(self):
        with self.assertRaises(Stop):
            plan(encode({"_id":"a","_type":"post","mainImage":{"asset":{"_ref":"image-absent"}}}))
    def test_wrong_url_rejected(self):
        a=self.asset();a["url"]="https://other.example/image.png"
        with self.assertRaises(Stop): plan(encode(a))
    def test_duplicate_id_rejected(self):
        a=self.asset()
        with self.assertRaises(Stop): plan(encode(a,a))
if __name__=="__main__": unittest.main()
