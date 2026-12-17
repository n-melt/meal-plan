"""Exercise price-sheet conversion without creating or altering Excel workbooks."""
import importlib.util,json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('converter',Path(__file__).resolve().parents[1]/'tools/convert_workbooks.py');c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
class Sheet:
    def __init__(self,values): self.values=values
class Book(dict):
    @property
    def sheetnames(self):return list(self)
recipe=Book({'recipes':Sheet([['Recipe ID','Name of recipe','Tags','Prep time (minutes)','Cook time (minutes)','Instructions','Source URL'],['r','Meal','Tag',0,2,'Cook','https://example.com']]),'food IDs':Sheet([['Food ID','Standardized food name'],['f','Food']]),'ingredients':Sheet([['Recipe ID','Food ID','Quantity','Unit of measurement'],['r','f',1,'g']])})
headers=['store ID','store chain','Food ID','Quantity','Units','Price','date of most recent price check','product identifier/source']
class Tests(unittest.TestCase):
    def convert(self,rows):
        with tempfile.TemporaryDirectory() as d,patch.object(c.openpyxl,'load_workbook',side_effect=[recipe,Book({'01234':Sheet([headers]+rows)})]),patch.object(sys,'argv',['convert','--recipes','r.xlsx','--prices','p.xlsx','--out',d]):
            c.main();return json.loads((Path(d)/'prices.json').read_text())
    def test_latest_and_missing(self):
        x=self.convert([['a','Chain','f',100,'g',4,'2026-11-01','sku'],['a','Chain','f',100,'g',5,'2026-11-12','sku'],['a','Chain','f',100,'g',None,'2026-11-12','unknown']]);self.assertEqual(x['zipCodes'],['01234']);self.assertEqual(len(x['prices']),1);self.assertEqual(x['prices'][0]['price'],5)
    def test_bad_food(self):
        with self.assertRaises(ValueError):self.convert([['a','Chain','bad',100,'g',4,'2026-11-01','sku']])
    def test_conflicting_observations(self):
        with self.assertRaises(ValueError):self.convert([['a','Chain','f',100,'g',4,'2026-11-01','sku'],['a','Chain','f',100,'g',5,'2026-11-01','sku']])
if __name__=='__main__':unittest.main()
