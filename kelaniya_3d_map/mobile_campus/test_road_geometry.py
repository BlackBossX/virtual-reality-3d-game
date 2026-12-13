import unittest
from road_geometry import area,disjoint_union,boundary
class RoadUnionTests(unittest.TestCase):
 def test_crossing_has_one_continuous_surface_and_only_outer_curbs(self):
  a=[(-2,-5),(2,-5),(2,5),(-2,5)];b=[(-5,-2),(5,-2),(5,2),(-5,2)]
  self.assertAlmostEqual(sum(abs(area(p)) for p in disjoint_union([a,b])),64)
  self.assertEqual(len(boundary([a,b])),12)
 def test_duplicate_strips_do_not_duplicate_asphalt(self):
  p=[(0,0),(4,0),(4,4),(0,4)]
  self.assertAlmostEqual(sum(abs(area(q)) for q in disjoint_union([p,p])),16)
  self.assertEqual(len(boundary([p,p])),4)
 def test_touching_strips_remove_the_shared_curb(self):
  a=[(0,0),(4,0),(4,4),(0,4)];b=[(4,0),(8,0),(8,4),(4,4)]
  self.assertAlmostEqual(sum(abs(area(q)) for q in disjoint_union([a,b])),32)
  self.assertFalse(any(abs(p[0]-4)<1e-6 and abs(q[0]-4)<1e-6 for p,q in boundary([a,b])))
if __name__=='__main__':unittest.main()
