FIG = '<figure style="margin:24px 0;text-align:center"><img src="/guides/print-bridge/%s" alt="%s" width="%d" height="%d" loading="lazy" style="max-width:100%%;height:auto;border:1px solid #e3e7ef;border-radius:12px"><figcaption style="font-size:14px;color:#6b7280;margin-top:8px">%s</figcaption></figure>'

PAGE = dict(
kind='article', order=1, date='2026-12-18',
path='/guides/print-bridge/',
title='แชร์ Printer USB ในองค์กรโดยไม่ต้องเปิด SMB ด้วย Print Bridge | iDevApp',
description='แชร์ printer USB ให้หลายเครื่องสั่งพิมพ์ผ่าน RAW TCP 9100 โดยไม่ต้องเปิด File and Printer Sharing พร้อมจำกัด IP ขนาดงาน จำนวนการเชื่อมต่อ และ log ทุกงานพิมพ์',
eyebrow='ความปลอดภัยระบบไอที',
h1='แชร์ Printer USB ในองค์กรโดยไม่ต้องเปิด SMB',
lead='ใช้ RAW TCP 9100 แทนการแชร์ไฟล์ ปิดพอร์ต 139/445 ได้ และยังควบคุมได้ว่าเครื่องไหนสั่งพิมพ์ได้',
body='''
<p>ในองค์กรส่วนใหญ่มักมี printer ที่ต่อ USB อยู่กับคอมพิวเตอร์เครื่องเดียว แต่มีหลายเครื่องที่ต้องสั่งพิมพ์ วิธีที่ใช้กันทั่วไปคือเปิด <strong>File and Printer Sharing (SMB)</strong> แล้วแชร์ printer ผ่าน Windows ซึ่งตั้งค่าง่าย แต่ก็เปิดช่องทางที่มัลแวร์และ ransomware ใช้แพร่กระจายในเครือข่ายไปด้วย บทความนี้แนะนำ <strong>Print Bridge</strong> เครื่องมือที่เราเขียนขึ้นเพื่อแชร์ printer USB โดยไม่ต้องเปิด SMB</p>
''' + FIG % ('cover.webp', 'Print Bridge แชร์ Printer USB โดยไม่ต้องเปิด SMB', 1200, 630, 'Client ส่งงานพิมพ์ทาง TCP 9100 ไปที่ Host แล้ว Host ส่งต่อเข้า printer ทาง USB') + '''

<h2>ทำไมไม่ควรเปิด SMB เพื่อแชร์ printer</h2>
<ul>
<li>SMB ใช้พอร์ต 139 และ 445 ซึ่งเป็นเป้าหมายหลักของการโจมตี เช่น WannaCry และ ransomware อีกหลายตระกูล</li>
<li>การเปิด File and Printer Sharing มักทำให้เครื่องนั้นแชร์อย่างอื่นได้ด้วย ไม่ใช่แค่ printer</li>
<li>หลายองค์กรมีนโยบายปิด SMB บนเครื่องผู้ใช้อยู่แล้ว การเปิดเพื่อ printer เครื่องเดียวจึงขัดกับนโยบาย</li>
</ul>

<h2>Print Bridge ทำงานอย่างไร</h2>
<p>Print Bridge ใช้โปรโตคอล <strong>RAW TCP พอร์ต 9100</strong> แบบเดียวกับ printer เครือข่ายทั่วไป แบ่งเป็นสองฝั่ง</p>
<ul>
<li><strong>เครื่อง Host</strong> คือเครื่องที่เสียบ printer USB อยู่ จะรันบริการเบื้องหลังที่รับงานพิมพ์ทางพอร์ต 9100 แล้วส่งต่อเข้า printer</li>
<li><strong>เครื่อง Client</strong> คือเครื่องอื่นที่จะสั่งพิมพ์ จะเพิ่ม printer แบบ Standard TCP/IP ที่ชี้ไปหาเครื่อง Host</li>
</ul>
<p>เครื่อง Client มองเห็นเครื่อง Host เป็น printer เครือข่ายตัวหนึ่ง จึงใช้ได้กับ printer ทุกรุ่นที่มีไดรเวอร์ Windows และใช้กับโปรแกรมใดก็ได้ที่สั่งพิมพ์ได้ตามปกติ</p>

<h2>ความสามารถหลัก</h2>
<ul>
<li>ติดตั้งผ่านหน้าจอด้วยไฟล์ .exe ไฟล์เดียว ไม่ต้องลงโปรแกรมเสริม</li>
<li>กำหนดเครื่องที่สั่งพิมพ์ได้ เป็น IP รายเครื่องหรือทั้ง subnet และตั้ง Firewall ให้เปิดเฉพาะ IP ในรายการ</li>
<li>จำกัดขนาดงานพิมพ์ต่องาน (ค่าเริ่มต้น 50 MB) และจำนวนการเชื่อมต่อพร้อมกัน</li>
<li>หยุดการแชร์ชั่วคราวได้ด้วยปุ่มเดียว โดยไม่ต้องถอนการติดตั้ง</li>
<li>บันทึก log ทุกงานพิมพ์ และทุกการเชื่อมต่อที่ถูกปฏิเสธ</li>
<li>ฝั่ง Client ติดตั้งไดรเวอร์จากไฟล์ .inf หรือ .zip ได้ในโปรแกรม</li>
<li>ใช้ชื่อเครื่องแทน IP ได้ ในกรณีที่เครื่อง Host รับ IP จาก DHCP</li>
<li>ติดตั้งแบบไม่มีหน้าต่างผ่าน GPO หรือ script ได้</li>
</ul>

<h2>ดาวน์โหลด</h2>
<p><a class="btn btn-primary" href="/updates/files/print-bridge-1.4.2.zip" download>ดาวน์โหลด Print Bridge 1.4.2 (ZIP, 197 KB)</a></p>
<ul>
<li>ในไฟล์มี <code>PrintBridge-Host-Setup.exe</code>, <code>PrintBridge-Client-Setup.exe</code>, <code>README.txt</code> และโฟลเดอร์ <code>driver</code></li>
<li>รองรับ Windows 10 และ 11 ต้องใช้สิทธิ์ Administrator</li>
<li>SHA-256: <code style="word-break:break-all">c964eadaa12458f37df1ad88d3994b52af70acfab974deab2a22394cc10fd3e0</code></li>
<li>ไฟล์ยังไม่ได้เซ็น code signing ถ้า Windows SmartScreen เตือน ให้กด More info แล้วกด Run anyway หรือคลิกขวาที่ไฟล์ zip &gt; Properties &gt; ติ๊ก Unblock ก่อนแตกไฟล์</li>
</ul>

<h2>ขั้นตอนที่ 1: ติดตั้งเครื่อง Host</h2>
<ol>
<li>ติดตั้ง printer USB ในเครื่อง Host และลองพิมพ์หน้าทดสอบให้ออกก่อน</li>
<li>ดับเบิลคลิก <code>PrintBridge-Host-Setup.exe</code> แล้วกด Yes ที่หน้าต่าง UAC</li>
<li>เลือก printer ที่จะแชร์ พอร์ตใช้ค่าเริ่มต้น 9100</li>
<li>ใส่ IP หรือ subnet ของเครื่องที่อนุญาตให้สั่งพิมพ์ บรรทัดละ 1 รายการ</li>
<li>ตั้งเพดานขนาดงานและจำนวนการเชื่อมต่อ หรือใช้ค่าเริ่มต้น</li>
<li>กด <strong>ติดตั้ง</strong> แล้วรอให้สถานะขึ้น "กำลังทำงาน" สีเขียว</li>
<li>จด IP หรือชื่อเครื่อง Host ไว้ใช้ตอนติดตั้ง Client</li>
</ol>
''' + FIG % ('host.webp', 'หน้าตั้งค่า Print Bridge เครื่อง Host', 598, 789, 'หน้าตั้งค่าเครื่อง Host พร้อมการตั้งค่าความปลอดภัย') + '''
<p>เครื่อง Host ควรเปิดเครื่องไว้ตลอดและปิดโหมด Sleep ส่วนหน้าตั้งค่าไม่ต้องเปิดค้างไว้ เพราะบริการรันเบื้องหลังเองทุกครั้งที่เปิดเครื่อง ถ้าต้องการแก้ค่าภายหลัง ให้เปิดจาก Start menu &gt; Print Bridge Settings</p>

<h2>ขั้นตอนที่ 2: ติดตั้งไดรเวอร์ที่เครื่อง Client</h2>
<p>เครื่อง Client ต้องมีไดรเวอร์ของรุ่น printer ที่ใช้ เปิด <code>PrintBridge-Client-Setup.exe</code> ไปที่แท็บ <strong>2. ไดรเวอร์</strong> แล้วกด <strong>ติดตั้งจากไฟล์</strong> หรือ <strong>ติดตั้งจากโฟลเดอร์</strong> ถ้าไดรเวอร์จากผู้ผลิตเป็นไฟล์ .exe ให้แตกไฟล์ออกมาก่อน เช่นด้วย 7-Zip</p>
''' + FIG % ('client-driver.webp', 'แท็บไดรเวอร์ของ Print Bridge Client', 598, 672, 'แท็บไดรเวอร์ แสดงไดรเวอร์ที่มีในเครื่องและปุ่มติดตั้งเพิ่ม') + '''

<h2>ขั้นตอนที่ 3: เพิ่ม printer ที่เครื่อง Client</h2>
<ol>
<li>ไปที่แท็บ <strong>1. ติดตั้ง printer</strong></li>
<li>ใส่ IP หรือชื่อเครื่อง Host แล้วกด <strong>ตรวจชื่อ / การเชื่อมต่อ</strong> ต้องขึ้นเครื่องหมายถูกสีเขียว</li>
<li>ตั้งชื่อ printer ที่จะแสดงในเครื่อง และเลือกไดรเวอร์</li>
<li>กด <strong>ติดตั้ง printer</strong> โปรแกรมจะพิมพ์หน้าทดสอบให้</li>
</ol>
''' + FIG % ('client-install.webp', 'แท็บติดตั้ง printer ของ Print Bridge Client', 597, 671, 'แท็บติดตั้ง printer ฝั่ง Client') + '''
<p>หลังติดตั้งแล้ว สั่งพิมพ์จากโปรแกรมใดก็ได้ตามปกติ ถ้าต้องการลบ printer หรือพิมพ์หน้าทดสอบอีกครั้ง ให้ใช้แท็บ <strong>3. printer ในเครื่อง</strong></p>
''' + FIG % ('client-printers.webp', 'แท็บ printer ในเครื่องของ Print Bridge Client', 598, 671, 'แท็บ printer ในเครื่อง ใช้ลบหรือพิมพ์หน้าทดสอบ') + '''

<h2>ติดตั้งหลายเครื่องพร้อมกัน</h2>
<p>ถ้าต้องติดตั้งหลายเครื่อง ใช้คำสั่งแบบไม่มีหน้าต่างผ่าน GPO Startup Script หรือเครื่องมือกระจายซอฟต์แวร์ได้</p>
<pre><code>PrintBridge-Host-Setup.exe -Printer "&lt;ชื่อ printer&gt;" -Allow 192.168.1.0/24 -MaxJobMB 50 -Quiet
PrintBridge-Client-Setup.exe -HostIP PRN-HOST01 -Name "Printer (Bridge)" -Driver "&lt;ชื่อไดรเวอร์&gt;" -Default -Quiet</code></pre>

<h2>ข้อควรรู้ด้านความปลอดภัย</h2>
<ul>
<li>RAW 9100 ไม่เข้ารหัสและไม่มีการยืนยันตัวตน เหมือน printer เครือข่ายทั่วไป จึงควรใช้ใน LAN ภายในเท่านั้น</li>
<li>จำกัดรายการ IP ที่อนุญาตให้แคบที่สุด ถ้าทำได้ให้ระบุทีละเครื่อง</li>
<li>เปิดการจำกัดขนาดงานและการเชื่อมต่อไว้เสมอ เพื่อกันเครื่อง Host ล่ม</li>
<li>เครื่อง Host ควรจอง IP ไว้ใน DHCP หรือให้ Client ใช้ชื่อเครื่องแทน IP</li>
<li>ใช้ไดรเวอร์จากเว็บผู้ผลิต printer เท่านั้น</li>
</ul>

<h2>สรุป</h2>
<p>Print Bridge ช่วยให้แชร์ printer USB ในองค์กรได้โดยไม่ต้องเปิด SMB ลดช่องทางการโจมตีในเครือข่าย และยังควบคุมได้ว่าเครื่องไหนสั่งพิมพ์ได้ พร้อม log สำหรับตรวจสอบย้อนหลัง ดาวน์โหลดไปใช้ได้ฟรี ถ้ามีข้อเสนอแนะหรือพบปัญหา ติดต่อทีมงานได้เลย</p>
<div class="cta"><a class="btn btn-primary" href="/updates/files/print-bridge-1.4.2.zip" download>ดาวน์โหลด Print Bridge</a> <a class="btn" href="/contact/">ติดต่อทีมงาน</a></div>
''')
