"""Build an owner-only offline Windows x64 host kit for a pinned release."""
import hashlib, json, os, pathlib, shutil, subprocess, sys, tempfile, urllib.request, zipfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
DATA=pathlib.Path(os.environ.get('STUDIO_DATA_DIR',str(ROOT/'.studio/online'))).resolve()
VERSION='24.20.0'
BASE=f'https://nodejs.org/dist/v{VERSION}/'
CACHE=DATA/'runtime-cache'
CACHE.mkdir(parents=True,exist_ok=True)
def get(url,dst):
    temp=dst.with_suffix(dst.suffix+'.part')
    with urllib.request.urlopen(url,timeout=60) as src,open(temp,'wb') as out: shutil.copyfileobj(src,out)
    os.replace(temp,dst)
def sha(p):
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
    return h.hexdigest()
def main():
    revision=sys.argv[1] if len(sys.argv)>1 else (DATA/'active-release').read_text().strip()
    if len(revision)!=64 or any(c not in '0123456789abcdef' for c in revision): raise ValueError('Invalid release')
    source=DATA/'releases'/revision
    if not (source/'deck.json').is_file(): raise ValueError('Missing release')
    checks=CACHE/f'SHASUMS256-v{VERSION}.txt'
    if not checks.exists(): get(BASE+'SHASUMS256.txt',checks)
    target=CACHE/f'node-v{VERSION}-win-x64.exe'
    expected=next(line.split()[0] for line in checks.read_text().splitlines() if line.split()[-1]=='win-x64/node.exe')
    if not target.exists() or sha(target)!=expected: get(BASE+'win-x64/node.exe',target)
    if sha(target)!=expected: raise ValueError('Node executable checksum mismatch')
    exports=DATA/'exports';exports.mkdir(parents=True,exist_ok=True)
    out=exports/(revision+'-windows.zip')
    with tempfile.TemporaryDirectory(prefix='studio-kit-') as d:
        stage=pathlib.Path(d)/'Presentation-Studio';stage.mkdir()
        for name in ('dist','server','shared','tools'):
            shutil.copytree(ROOT/name,stage/name,ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copytree(source,stage/'deck')
        for name in ('package.json','package-lock.json'): shutil.copy2(ROOT/name,stage/name)
        subprocess.run(['npm','ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund','--prefer-offline'],cwd=stage,check=True,stdout=subprocess.DEVNULL)
        shutil.copy2(target,stage/'node.exe')
        (stage/'START.cmd').write_text('@echo off\r\ncd /d "%~dp0"\r\nset "PORT=4173"\r\nset "STUDIO_BIND=127.0.0.1"\r\nset "STUDIO_PUBLIC_ORIGIN="\r\nset "STUDIO_DATA_DIR=%CD%\\.studio"\r\nset "STUDIO_DECK_DIR=%CD%\\deck"\r\nstart "" http://127.0.0.1:4173/studio\r\necho Presentation Studio local server. Keep this window open.\r\necho Owner key is in .studio\\owner.key after startup. Open it locally with Notepad.\r\nnode.exe server\\index.ts\r\npause\r\n',encoding='ascii',newline='')
        (stage/'START-LAN.cmd').write_text('@echo off\r\ncd /d "%~dp0"\r\necho OFFLINE LAN HOST - connect all devices to one trusted private Wi-Fi/router.\r\necho Run ipconfig to find your laptop\'s LAN IPv4 address.\r\nipconfig\r\nset "STUDIO_BIND="\r\nset /p "STUDIO_BIND=Private IPv4 address (10.x.x.x, 172.16-31.x.x or 192.168.x.x): "\r\nif not defined STUDIO_BIND exit /b 1\r\nset "PORT=4173"\r\nset "STUDIO_DATA_DIR=%CD%\\.studio"\r\nset "STUDIO_DECK_DIR=%CD%\\deck"\r\nset "STUDIO_TLS_CERT="\r\nset "STUDIO_TLS_KEY="\r\nset "STUDIO_ALLOW_PRIVATE_HTTP="\r\nset /p "MODE=Type HTTPS for a pre-trusted certificate or HTTP for isolated test Wi-Fi: "\r\nif /I "%MODE%"=="HTTPS" goto tls\r\nif /I not "%MODE%"=="HTTP" exit /b 1\r\necho WARNING: HTTP exposes session tokens to the local network. Use only trusted, isolated test Wi-Fi and placeholder content.\r\nset "CONFIRM="\r\nset /p "CONFIRM=Type YES to proceed: "\r\nif /I not "%CONFIRM%"=="YES" exit /b 1\r\nset "STUDIO_ALLOW_PRIVATE_HTTP=1"\r\nset "STUDIO_PUBLIC_ORIGIN=http://%STUDIO_BIND%:4173"\r\ngoto run\r\n:tls\r\nset /p "STUDIO_TLS_CERT=Path to trusted PEM certificate chain: "\r\nset /p "STUDIO_TLS_KEY=Path to matching PEM private key: "\r\nset /p "STUDIO_PUBLIC_ORIGIN=HTTPS origin matching certificate, with port 4173: "\r\n:run\r\necho Open %STUDIO_PUBLIC_ORIGIN%/studio after the server starts.\r\necho Allow Windows Firewall only on the trusted private network if prompted.\r\necho Use the local .studio\\owner.key to sign in and pair each team member.\r\nnode.exe server\\index.ts\r\npause\r\n',encoding='ascii',newline='')
        (stage/'README-OFFLINE.txt').write_text('OFFLINE HOST KIT - PRIVATE: contains speaker notes. Do not distribute.\nExtract this archive before starting. Double click START.cmd; refresh browser if it opens before server starts. No installation or internet is needed. On first start a fresh owner key is created in .studio/owner.key; use it in /presenter. /display is projector, /offline is standalone. Use /session to pair authorized devices. For a separate local LAN, run START-LAN.cmd. Use HTTPS with a certificate already trusted by all devices for defense; HTTP mode is only for an isolated trusted test network with placeholder slides. Configure Windows Firewall appropriately. Loopback default does not expose the server to phones. Do not copy online keys or database.\nSource release: '+revision+'\n')
        if (ROOT/'README.md').exists(): shutil.copy2(ROOT/'README.md',stage/'README.md')
        pdf=exports/(revision+'.pdf')
        if pdf.exists(): shutil.copy2(pdf,stage/'emergency.pdf')
        tmp=out.with_suffix('.zip.part')
        with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
            for f in stage.rglob('*'):
                if f.is_file() and not f.is_symlink(): z.write(f,f.relative_to(stage.parent))
        with zipfile.ZipFile(tmp) as z:
            if z.testzip(): raise ValueError('ZIP integrity failed')
            names=z.namelist()
            if any('/.studio/' in n or n.endswith('owner.key') for n in names): raise ValueError('Credential in kit')
            if not any(n.endswith('/node.exe') for n in names): raise ValueError('Missing portable runtime')
        os.replace(tmp,out);os.chmod(out,0o600)
        print(json.dumps({'revision':revision,'archive':str(out),'bytes':out.stat().st_size,'sha256':sha(out),'node_sha256':expected}))
if __name__=='__main__': main()
