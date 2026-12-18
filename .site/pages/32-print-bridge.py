DL = '/updates/files/print-bridge-1.4.2.zip'
SHA = 'c964eadaa12458f37df1ad88d3994b52af70acfab974deab2a22394cc10fd3e0'

PAGE = dict(
kind='article', order=1, date='2026-12-18',
path='/guides/print-bridge/',
title='แชร์ Printer USB ในองค์กรโดยไม่ต้องเปิด SMB ด้วย Print Bridge | iDevApp',
description='แชร์ printer USB ให้หลายเครื่องสั่งพิมพ์ผ่าน RAW TCP 9100 โดยไม่ต้องเปิด File and Printer Sharing พร้อมจำกัด IP ขนาดงาน จำนวนการเชื่อมต่อ และ log ทุกงานพิมพ์ ดาวน์โหลดฟรี',
eyebrow='ความปลอดภัยระบบไอที',
h1='แชร์ Printer USB ในองค์กรโดยไม่ต้องเปิด SMB',
lead='ใช้ RAW TCP 9100 แทนการแชร์ไฟล์ ปิดพอร์ต 139/445 ได้ และยังควบคุมได้ว่าเครื่องไหนสั่งพิมพ์ได้',
body='''
<div class="g-rich">
<p class="g-intro">หลายหน่วยงานมี printer ต่อ USB อยู่กับคอมพิวเตอร์เครื่องเดียว แต่มีหลายเครื่องที่ต้องสั่งพิมพ์ วิธีที่ใช้กันทั่วไปคือเปิด <strong>File and Printer Sharing (SMB)</strong> ซึ่งตั้งค่าง่าย แต่ก็เปิดช่องทางที่มัลแวร์และ ransomware ใช้แพร่กระจายในเครือข่ายไปด้วย <strong>Print Bridge</strong> คือเครื่องมือที่เราทำขึ้นเพื่อแชร์ printer USB โดยไม่ต้องเปิด SMB</p>

<figure class="g-figure"><img src="/guides/print-bridge/cover.webp" alt="Print Bridge แชร์ Printer USB โดยไม่ต้องเปิด SMB" width="1200" height="630"></figure>

<nav class="g-toc" aria-label="สารบัญ"><b>ในบทความนี้</b><ol>
<li><a href="#why">ทำไมไม่ควรเปิด SMB</a></li>
<li><a href="#how">Print Bridge ทำงานอย่างไร</a></li>
<li><a href="#features">ความสามารถหลัก</a></li>
<li><a href="#download">ดาวน์โหลด</a></li>
<li><a href="#host">ติดตั้งเครื่อง Host</a></li>
<li><a href="#client">ติดตั้งเครื่อง Client</a></li>
<li><a href="#gpo">ติดตั้งหลายเครื่องพร้อมกัน</a></li>
<li><a href="#security">ข้อควรรู้ด้านความปลอดภัย</a></li>
</ol></nav>

<h2 id="why">ทำไมไม่ควรเปิด SMB เพื่อแชร์ printer</h2>
<div class="g-compare">
<div class="bad"><b>แชร์ผ่าน SMB</b><ul>
<li>ต้องเปิดพอร์ต 139 และ 445 ซึ่งเป็นเป้าหมายหลักของ WannaCry และ ransomware หลายตระกูล</li>
<li>เครื่องนั้นมักแชร์อย่างอื่นได้ด้วย ไม่ใช่แค่ printer</li>
<li>ขัดกับนโยบายปิด SMB บนเครื่องผู้ใช้ของหลายองค์กร</li>
</ul></div>
<div class="good"><b>แชร์ผ่าน Print Bridge</b><ul>
<li>เปิดแค่พอร์ต 9100 และรับได้อย่างเดียวคืองานพิมพ์</li>
<li>Firewall เปิดเฉพาะ IP ที่อนุญาต</li>
<li>ปิด SMB ทั้งเครื่องได้ตามนโยบาย</li>
</ul></div>
</div>

<h2 id="how">Print Bridge ทำงานอย่างไร</h2>
<p>Print Bridge ใช้โปรโตคอล <strong>RAW TCP พอร์ต 9100</strong> แบบเดียวกับ printer เครือข่ายทั่วไป แบ่งเป็นสองฝั่ง</p>
<ul>
<li><strong>เครื่อง Host</strong> คือเครื่องที่เสียบ printer USB รันบริการเบื้องหลังที่รับงานทางพอร์ต 9100 แล้วส่งต่อเข้า printer</li>
<li><strong>เครื่อง Client</strong> คือเครื่องที่จะสั่งพิมพ์ เพิ่ม printer แบบ Standard TCP/IP ที่ชี้ไปหาเครื่อง Host</li>
</ul>
<p>เครื่อง Client มองเห็น Host เป็น printer เครือข่ายตัวหนึ่ง จึงใช้ได้กับ printer ทุกรุ่นที่มีไดรเวอร์ Windows และสั่งพิมพ์จากโปรแกรมใดก็ได้ตามปกติ</p>

<h2 id="features">ความสามารถหลัก</h2>
<ul class="g-features">
<li><b>ติดตั้งง่าย</b>ไฟล์ .exe ไฟล์เดียว มีหน้าจอตั้งค่า ไม่ต้องลงโปรแกรมเสริม</li>
<li><b>จำกัดเครื่องที่สั่งพิมพ์ได้</b>ระบุเป็น IP รายเครื่องหรือทั้ง subnet และตั้ง Firewall ให้อัตโนมัติ</li>
<li><b>กันเครื่อง Host ล่ม</b>จำกัดขนาดงานต่องานและจำนวนการเชื่อมต่อพร้อมกัน</li>
<li><b>หยุดการแชร์ได้ทันที</b>ปุ่มเดียว ไม่ต้องถอนการติดตั้ง</li>
<li><b>มี Log ตรวจสอบได้</b>บันทึกทุกงานพิมพ์ และทุกการเชื่อมต่อที่ถูกปฏิเสธ</li>
<li><b>จัดการไดรเวอร์ในตัว</b>ฝั่ง Client ติดตั้งไดรเวอร์จาก .inf หรือ .zip ได้ในโปรแกรม</li>
<li><b>รองรับ DHCP</b>ใช้ชื่อเครื่อง Host แทน IP ได้</li>
<li><b>ติดตั้งทีละหลายเครื่อง</b>สั่งผ่าน GPO หรือ script แบบไม่มีหน้าต่าง</li>
</ul>

<h2 id="download">ดาวน์โหลด</h2>
<div class="g-download">
<div class="d-info"><b>Print Bridge 1.4.2</b>
<p>ZIP 197 KB · Windows 10/11 · ต้องใช้สิทธิ์ Administrator<br>มี Host Setup, Client Setup, README และโฟลเดอร์ driver</p>
<p>SHA-256 <code>''' + SHA + '''</code></p></div>
<a class="btn btn-primary" href="''' + DL + '''" download>ดาวน์โหลดฟรี</a>
</div>
<p class="g-note">ไฟล์ยังไม่ได้เซ็น code signing ถ้า Windows SmartScreen เตือน ให้กด More info แล้วกด Run anyway หรือคลิกขวาที่ไฟล์ zip &gt; Properties &gt; ติ๊ก Unblock ก่อนแตกไฟล์</p>

<h2 id="host">ติดตั้งเครื่อง Host</h2>
<ol class="g-steps">
<li>ติดตั้ง printer USB ในเครื่อง Host และลองพิมพ์หน้าทดสอบให้ออกก่อน</li>
<li>ดับเบิลคลิก <code>PrintBridge-Host-Setup.exe</code> แล้วกด Yes ที่หน้าต่าง UAC</li>
<li>เลือก printer ที่จะแชร์ พอร์ตใช้ค่าเริ่มต้น 9100</li>
<li>ใส่ IP หรือ subnet ของเครื่องที่อนุญาตให้สั่งพิมพ์ บรรทัดละ 1 รายการ</li>
<li>ตั้งเพดานขนาดงานและจำนวนการเชื่อมต่อ หรือใช้ค่าเริ่มต้น</li>
<li>กด <strong>ติดตั้ง</strong> แล้วรอให้สถานะขึ้น "กำลังทำงาน" สีเขียว</li>
<li>จด IP หรือชื่อเครื่อง Host ไว้ใช้ตอนติดตั้ง Client</li>
</ol>
<figure class="g-figure narrow"><img src="/guides/print-bridge/host.webp" alt="หน้าตั้งค่า Print Bridge เครื่อง Host" width="598" height="789" loading="lazy"><figcaption>หน้าตั้งค่าเครื่อง Host พร้อมการตั้งค่าความปลอดภัย</figcaption></figure>
<div class="tip">เครื่อง Host ควรเปิดไว้ตลอดและปิดโหมด Sleep หน้าตั้งค่าไม่ต้องเปิดค้าง บริการรันเบื้องหลังเองทุกครั้งที่เปิดเครื่อง ถ้าจะแก้ค่าภายหลัง เปิดจาก Start menu &gt; Print Bridge Settings</div>

<h2 id="client">ติดตั้งเครื่อง Client</h2>
<ol class="g-steps">
<li>เปิด <code>PrintBridge-Client-Setup.exe</code> ถ้าเครื่องยังไม่มีไดรเวอร์ของ printer ให้ไปที่แท็บ <strong>2. ไดรเวอร์</strong> แล้วติดตั้งจากไฟล์ .inf / .zip หรือจากโฟลเดอร์ ไดรเวอร์จากผู้ผลิตที่เป็น .exe ให้แตกไฟล์ด้วย 7-Zip ก่อน</li>
<li>ไปที่แท็บ <strong>1. ติดตั้ง printer</strong> ใส่ IP หรือชื่อเครื่อง Host แล้วกด <strong>ตรวจชื่อ / การเชื่อมต่อ</strong> ต้องขึ้นเครื่องหมายถูกสีเขียว</li>
<li>ตั้งชื่อ printer ที่จะแสดงในเครื่อง และเลือกไดรเวอร์</li>
<li>กด <strong>ติดตั้ง printer</strong> โปรแกรมจะพิมพ์หน้าทดสอบให้</li>
<li>ถ้าต้องการลบ printer หรือพิมพ์หน้าทดสอบอีกครั้ง ใช้แท็บ <strong>3. printer ในเครื่อง</strong></li>
</ol>
<div class="g-shots">
<figure><a href="/guides/print-bridge/client-install.webp"><img src="/guides/print-bridge/client-install.webp" alt="แท็บติดตั้ง printer" width="597" height="671" loading="lazy"></a><figcaption>1. ติดตั้ง printer</figcaption></figure>
<figure><a href="/guides/print-bridge/client-driver.webp"><img src="/guides/print-bridge/client-driver.webp" alt="แท็บไดรเวอร์" width="598" height="672" loading="lazy"></a><figcaption>2. ไดรเวอร์</figcaption></figure>
<figure><a href="/guides/print-bridge/client-printers.webp"><img src="/guides/print-bridge/client-printers.webp" alt="แท็บ printer ในเครื่อง" width="598" height="671" loading="lazy"></a><figcaption>3. printer ในเครื่อง</figcaption></figure>
</div>
<p>หลังติดตั้งแล้ว สั่งพิมพ์จากโปรแกรมใดก็ได้ตามปกติ ไม่ต้องเปิดโปรแกรมนี้ค้างไว้</p>

<h2 id="gpo">ติดตั้งหลายเครื่องพร้อมกัน</h2>
<p>ใช้คำสั่งแบบไม่มีหน้าต่างผ่าน GPO Startup Script หรือเครื่องมือกระจายซอฟต์แวร์ได้</p>
<pre><code>PrintBridge-Host-Setup.exe -Printer "&lt;ชื่อ printer&gt;" -Allow 192.168.1.0/24 -MaxJobMB 50 -Quiet
PrintBridge-Client-Setup.exe -HostIP PRN-HOST01 -Name "Printer (Bridge)" -Driver "&lt;ชื่อไดรเวอร์&gt;" -Default -Quiet</code></pre>

<h2 id="security">ข้อควรรู้ด้านความปลอดภัย</h2>
<div class="warn"><strong>RAW 9100 ไม่เข้ารหัสและไม่มีการยืนยันตัวตน</strong> เหมือน printer เครือข่ายทั่วไป จึงควรใช้ใน LAN ภายในเท่านั้น
<ul>
<li>จำกัดรายการ IP ที่อนุญาตให้แคบที่สุด ถ้าทำได้ให้ระบุทีละเครื่อง</li>
<li>เปิดการจำกัดขนาดงานและการเชื่อมต่อไว้เสมอ</li>
<li>เครื่อง Host ควรจอง IP ไว้ใน DHCP หรือให้ Client ใช้ชื่อเครื่องแทน IP</li>
<li>ใช้ไดรเวอร์จากเว็บผู้ผลิต printer เท่านั้น</li>
</ul></div>

<div class="g-summary"><strong>สรุป</strong> Print Bridge ช่วยให้แชร์ printer USB ในองค์กรได้โดยไม่ต้องเปิด SMB ลดช่องทางการโจมตีในเครือข่าย ควบคุมได้ว่าเครื่องไหนสั่งพิมพ์ได้ และมี log ตรวจสอบย้อนหลัง ดาวน์โหลดไปใช้ได้ฟรี ถ้าพบปัญหาหรือมีข้อเสนอแนะ ติดต่อทีมงานได้เลย</div>
<div class="cta"><a class="btn btn-primary" href="''' + DL + '''" download>ดาวน์โหลด Print Bridge</a> <a class="btn btn-ghost" href="/contact/">ติดต่อทีมงาน</a></div>
</div>
''')
