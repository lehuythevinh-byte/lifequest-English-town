# =============================================================================
# KIỂM THỬ TỰ ĐỘNG CHO SERVER RELAY AI (v113/server.py)
#
# Không gọi Claude thật: phản hồi của Claude được giả lập, nên chạy test không
# cần API key và không tốn tiền.
# Chạy: python -m unittest discover -s tests -v
# =============================================================================
import importlib.util, json, os, threading, unittest
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from unittest.mock import patch
# Nạp v113/server.py như một module tên "relay" (thư mục v113 không phải package).
spec=importlib.util.spec_from_file_location('relay',Path(__file__).resolve().parents[1]/'v113/server.py')
m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)

class Response:
 # Phản hồi Claude giả: kết quả Word Helper giải nghĩa từ "resilient" dạng JSON.
 def __enter__(self): return self
 def __exit__(self,*a): pass
 def read(self,*a): return json.dumps({'content':[{'type':'text','text':'{"term":"resilient","meaning":"able to recover","vi":"kiên cường","example":"Be resilient.","notes":"adjective"}'}],'stop_reason':'end_turn','usage':{}}).encode()

class Tests(unittest.TestCase):
 def test_conversion(self):
  # Yêu cầu kiểu Gemini được đổi đúng sang Claude: đúng model, nhận ra cần
  # JSON, và luôn có system prompt an toàn cho học sinh 11–15 tuổi.
  p,j=m.convert({'contents':[{'role':'user','parts':[{'text':'Explain resilient'}]}],'generationConfig':{'responseMimeType':'application/json'}})
  self.assertEqual(p['model'],m.MODEL); self.assertTrue(j); self.assertIn('aged 11–15',p['system'])

 def test_http(self):
  # Chạy server thật trên một cổng ngẫu nhiên để test qua HTTP.
  server=m.ThreadingHTTPServer(('127.0.0.1',0),m.Handler); thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start(); base='http://127.0.0.1:'+str(server.server_port)
  try:
   # Có key nhưng ENABLE_PUBLIC_AI=0 -> AI phải bị tắt (health báo chưa sẵn sàng, route AI trả 503).
   with patch.dict(os.environ,{'ANTHROPIC_API_KEY':'fake-test-key','ENABLE_PUBLIC_AI':'0'}):
    with urlopen(base+'/api/health') as r: self.assertFalse(json.load(r)['ai_ready'])
    with self.assertRaises(HTTPError) as c: urlopen(base+'/api/claude')
    self.assertEqual(c.exception.code,503)
   # Bật AI + giả lập Claude: cả route mới /api/claude và route cũ /api/gemini
   # đều phải hoạt động và trả kết quả theo định dạng Gemini "candidates".
   with patch.dict(os.environ,{'ANTHROPIC_API_KEY':'fake-test-key','ENABLE_PUBLIC_AI':'1'}),patch.object(m,'urlopen',return_value=Response()) as upstream:
    for route in ['/api/claude','/api/gemini']:
     with urlopen(base+route) as r: self.assertTrue(json.load(r)['ok'])
     req=Request(base+route,data=json.dumps({'model':'ignored','body':{'contents':[{'role':'user','parts':[{'text':'resilient'}]}],'generationConfig':{'responseMimeType':'application/json'}}}).encode(),headers={'Content-Type':'application/json'})
     with urlopen(req) as r: self.assertEqual(json.loads(json.load(r)['candidates'][0]['content']['parts'][0]['text'])['term'],'resilient')
    self.assertEqual(upstream.call_count,2)
    # Frontend gửi model 'ignored' nhưng server vẫn phải dùng MODEL cố định.
    self.assertEqual(json.loads(upstream.call_args.args[0].data)['model'],m.MODEL)
    # Request lớn hơn 64 KiB (mặc định) -> 413, không gọi Claude.
    big=json.dumps({'contents':[{'role':'user','parts':[{'text':'x'*70000}]}]}).encode()
    with self.assertRaises(HTTPError) as c: urlopen(Request(base+'/api/claude',data=big,headers={'Content-Type':'application/json'}))
    self.assertEqual(c.exception.code,413); c.exception.close()
    # Hết hạn mức ngày -> 429, không gọi Claude; health báo đúng số đã dùng.
    with patch.dict(os.environ,{'AI_DAILY_LIMIT':'2'}):
     with urlopen(base+'/api/health') as r: h=json.load(r); self.assertEqual((h['ai_requests_today'],h['ai_daily_limit']),(2,2))
     with self.assertRaises(HTTPError) as c: urlopen(req)
     self.assertEqual(c.exception.code,429); c.exception.close()
    self.assertEqual(upstream.call_count,2)
   # Trình duyệt hỗ trợ gzip thì trang game phải được gửi dạng nén
   # (cần chạy build.py trước để có index.html.gz).
   req=Request(base+'/',method='HEAD',headers={'Accept-Encoding':'gzip'})
   with urlopen(req) as r: self.assertEqual(r.headers['Content-Encoding'],'gzip'); etag=r.headers['ETag']
   self.assertTrue(etag)
   # Mở lại game với ETag cũ -> server trả 304, không gửi lại ~117 MB.
   req=Request(base+'/',method='HEAD',headers={'Accept-Encoding':'gzip','If-None-Match':etag})
   with self.assertRaises(HTTPError) as c: urlopen(req)
   self.assertEqual(c.exception.code,304); c.exception.close()
   # ETag sai (game đã build lại) -> gửi file mới bình thường.
   req=Request(base+'/',method='HEAD',headers={'Accept-Encoding':'gzip','If-None-Match':'"old"'})
   with urlopen(req) as r: self.assertEqual(r.status,200)
  finally: server.shutdown();server.server_close();thread.join()
if __name__=='__main__':unittest.main()
