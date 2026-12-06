/*
 * Install Crusader Modern.exe - sets up Crusader Modern next to a player's own
 * GOG copy of Crusader: No Remorse or No Regret. No admin rights needed.
 *
 * Payload, next to this exe:
 *   files\setup.ini      [setup] game=remorse|regret, name=..., gogid=..., launcher=<exe name>
 *   files\engine\        engine build (CrusaderEngine.exe + DLLs + data)
 *   files\launcher\      the game's launcher exe (+ anything else for the install root)
 *   files\hd\            optional HD pack (hdshapes, hdgumps*, hdmouse, hdfonts, flics_hd)
 *   files\docs\          README, licences (copied to the install folder)
 *
 * Steps: find the GOG game (registry, usual folders, or ask), extract the
 * cutscenes from GOG's CD image (GAME.GOG, read-only), copy the game data
 * (the GOG folder is never changed), add the engine, HD pack and settings,
 * make shortcuts and an uninstall entry.
 *
 * Command line (for testing): /gog "dir" /dest "dir" /quiet /noshortcuts
 * Uninstall: run with /uninstall (Uninstall.exe in the install folder does this).
 */
#ifndef UNICODE
#define UNICODE
#endif
#define _UNICODE
#define COBJMACROS
#include <windows.h>
#include <commctrl.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <objbase.h>
#include <stdio.h>
#include <wchar.h>

#define APP_TITLE L"Crusader Modern Setup"

static wchar_t g_payload[MAX_PATH], g_gog[MAX_PATH], g_dest[MAX_PATH], g_selfExe[MAX_PATH];
static wchar_t g_game[32], g_name[128], g_gogid[32], g_launcher[128], g_linkName[128];
static BOOL g_quiet = FALSE, g_noShortcuts = FALSE, g_ok = FALSE;
static HWND g_wnd, g_status, g_bar;
static ULONGLONG g_total, g_done;
static wchar_t g_error[1024];

/* ---------- small helpers ---------- */
static void join(wchar_t *out, const wchar_t *a, const wchar_t *b) {
	swprintf(out, MAX_PATH, L"%ls\\%ls", a, b);
}
static BOOL isDir(const wchar_t *p) {
	DWORD a = GetFileAttributesW(p);
	return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY);
}
static BOOL isFile(const wchar_t *p) {
	DWORD a = GetFileAttributesW(p);
	return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY);
}
/* "Crusader: No Remorse" -> "Crusader No Remorse" (no ':' allowed in file names) */
static void safeName(const wchar_t *in, wchar_t *out, int size) {
	int j = 0;
	for (int i = 0; in[i] && j < size - 1; i++)
		if (!wcschr(L":\\/*?\"<>|", in[i]))
			out[j++] = in[i];
	out[j] = 0;
}
static BOOL dirEmpty(const wchar_t *dir) {
	wchar_t pat[MAX_PATH];
	WIN32_FIND_DATAW fd;
	BOOL empty = TRUE;
	join(pat, dir, L"*");
	HANDLE h = FindFirstFileW(pat, &fd);
	if (h == INVALID_HANDLE_VALUE)
		return TRUE;
	do {
		if (wcscmp(fd.cFileName, L".") && wcscmp(fd.cFileName, L".."))
			empty = FALSE;
	} while (empty && FindNextFileW(h, &fd));
	FindClose(h);
	return empty;
}
static void message(const wchar_t *text, UINT icon) {
	if (!g_quiet)
		MessageBoxW(g_wnd, text, APP_TITLE, MB_OK | icon);
	else
		fwprintf(stderr, L"%ls\n", text);
}
static void setStatus(const wchar_t *fmt, const wchar_t *arg) {
	wchar_t buf[512];
	swprintf(buf, 512, fmt, arg ? arg : L"");
	if (g_status)
		SetWindowTextW(g_status, buf);
}
static void progress(ULONGLONG add) {
	g_done += add;
	if (g_bar && g_total)
		PostMessageW(g_bar, PBM_SETPOS, (WPARAM)(g_done * 1000 / g_total), 0);
}

/* A valid GOG folder has the game data and the CD image (or already-extracted FLICS). */
static BOOL validGog(const wchar_t *dir) {
	wchar_t p[MAX_PATH], q[MAX_PATH], r[MAX_PATH];
	join(p, dir, L"STATIC\\SHAPES.FLX");
	join(q, dir, L"GAME.GOG");
	join(r, dir, L"FLICS");
	return isFile(p) && (isFile(q) || isDir(r));
}

static BOOL findGog(void) {
	/* GOG Galaxy and the offline installers both register the install path. */
	wchar_t key[256], val[MAX_PATH];
	DWORD sz = sizeof(val);
	swprintf(key, 256, L"SOFTWARE\\WOW6432Node\\GOG.com\\Games\\%ls", g_gogid);
	if (RegGetValueW(HKEY_LOCAL_MACHINE, key, L"path", RRF_RT_REG_SZ, NULL, val, &sz) == ERROR_SUCCESS && validGog(val)) {
		wcscpy(g_gog, val);
		return TRUE;
	}
	sz = sizeof(val);
	swprintf(key, 256, L"SOFTWARE\\GOG.com\\Games\\%ls", g_gogid);
	if (RegGetValueW(HKEY_LOCAL_MACHINE, key, L"path", RRF_RT_REG_SZ, NULL, val, &sz) == ERROR_SUCCESS && validGog(val)) {
		wcscpy(g_gog, val);
		return TRUE;
	}
	const wchar_t *folder = wcscmp(g_game, L"regret") == 0 ? L"Crusader No Regret" : L"Crusader No Remorse";
	const wchar_t *bases[] = { L"C:\\GOG Games", L"C:\\Program Files (x86)\\GOG Galaxy\\Games",
							   L"C:\\Program Files\\GOG Galaxy\\Games", L"D:\\GOG Games", L"D:\\GOG Galaxy\\Games" };
	for (int i = 0; i < 5; i++) {
		swprintf(val, MAX_PATH, L"%ls\\%ls", bases[i], folder);
		if (validGog(val)) {
			wcscpy(g_gog, val);
			return TRUE;
		}
	}
	return FALSE;
}

static BOOL pickFolder(const wchar_t *title, wchar_t *out) {
	BROWSEINFOW bi = { 0 };
	bi.hwndOwner = g_wnd;
	bi.lpszTitle = title;
	bi.ulFlags = BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE;
	PIDLIST_ABSOLUTE pidl = SHBrowseForFolderW(&bi);
	if (!pidl)
		return FALSE;
	BOOL ok = SHGetPathFromIDListW(pidl, out);
	CoTaskMemFree(pidl);
	return ok;
}

static BOOL makeDirs(const wchar_t *path) {
	return SHCreateDirectoryExW(NULL, path, NULL) == ERROR_SUCCESS || isDir(path);
}

/* ---------- file copying with progress ---------- */
static ULONGLONG treeSize(const wchar_t *dir) {
	wchar_t pat[MAX_PATH], sub[MAX_PATH];
	WIN32_FIND_DATAW fd;
	ULONGLONG total = 0;
	join(pat, dir, L"*");
	HANDLE h = FindFirstFileW(pat, &fd);
	if (h == INVALID_HANDLE_VALUE)
		return 0;
	do {
		if (!wcscmp(fd.cFileName, L".") || !wcscmp(fd.cFileName, L".."))
			continue;
		if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
			join(sub, dir, fd.cFileName);
			total += treeSize(sub);
		} else {
			total += ((ULONGLONG)fd.nFileSizeHigh << 32) | fd.nFileSizeLow;
		}
	} while (FindNextFileW(h, &fd));
	FindClose(h);
	return total;
}

static BOOL copyTree(const wchar_t *src, const wchar_t *dst) {
	wchar_t pat[MAX_PATH], s[MAX_PATH], d[MAX_PATH];
	WIN32_FIND_DATAW fd;
	if (!makeDirs(dst)) {
		swprintf(g_error, 1024, L"Could not create the folder:\n%ls", dst);
		return FALSE;
	}
	join(pat, src, L"*");
	HANDLE h = FindFirstFileW(pat, &fd);
	if (h == INVALID_HANDLE_VALUE)
		return TRUE;
	BOOL ok = TRUE;
	do {
		if (!wcscmp(fd.cFileName, L".") || !wcscmp(fd.cFileName, L".."))
			continue;
		join(s, src, fd.cFileName);
		join(d, dst, fd.cFileName);
		if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
			ok = copyTree(s, d);
		} else {
			SetFileAttributesW(d, FILE_ATTRIBUTE_NORMAL);
			if (!CopyFileW(s, d, FALSE)) {
				swprintf(g_error, 1024, L"Could not copy\n%ls\nto\n%ls\n(error %lu)", s, d, GetLastError());
				ok = FALSE;
			}
			SetFileAttributesW(d, FILE_ATTRIBUTE_NORMAL); /* GOG files can be read-only */
			progress(((ULONGLONG)fd.nFileSizeHigh << 32) | fd.nFileSizeLow);
		}
	} while (ok && FindNextFileW(h, &fd));
	FindClose(h);
	return ok;
}

/* ---------- ISO 9660 extraction (GOG's GAME.GOG is a plain CD image) ---------- */
static HANDLE g_iso;

static BOOL isoRead(ULONGLONG lba, void *buf, DWORD len) {
	LARGE_INTEGER pos;
	DWORD got;
	pos.QuadPart = (LONGLONG)lba * 2048;
	return SetFilePointerEx(g_iso, pos, NULL, FILE_BEGIN) && ReadFile(g_iso, buf, len, &got, NULL) && got == len;
}

/* Walk a directory; size-only pass when dst is NULL. Only folders in `want`
 * are taken from the root (the cutscenes and data, not the DOS installer). */
static BOOL isoWalk(DWORD lba, DWORD size, const wchar_t *dst, BOOL root, ULONGLONG *bytes) {
	static const char *want[] = { "FLICS", "IDATA", "SOUND", "STATIC", "USECODE", NULL };
	BYTE *data = (BYTE *)malloc(size);
	if (!data || !isoRead(lba, data, size)) {
		free(data);
		swprintf(g_error, 1024, L"Could not read the GOG CD image (GAME.GOG).");
		return FALSE;
	}
	BOOL ok = TRUE;
	for (DWORD off = 0; off < size && ok;) {
		BYTE len = data[off];
		if (!len) {
			off = (off / 2048 + 1) * 2048;
			continue;
		}
		BYTE *rec = data + off;
		off += len;
		DWORD elba = *(DWORD *)(rec + 2), esize = *(DWORD *)(rec + 10);
		BYTE flags = rec[25], nlen = rec[32];
		if (nlen == 1 && (rec[33] == 0 || rec[33] == 1))
			continue;
		char name[256] = { 0 };
		memcpy(name, rec + 33, nlen);
		char *semi = strchr(name, ';');
		if (semi)
			*semi = 0;
		size_t nl = strlen(name);
		if (nl && name[nl - 1] == '.')
			name[nl - 1] = 0;
		if (root) {
			BOOL keep = FALSE;
			for (int i = 0; want[i]; i++)
				keep |= (flags & 2) && !_stricmp(name, want[i]);
			if (!keep)
				continue;
		}
		wchar_t wname[256], path[MAX_PATH];
		MultiByteToWideChar(CP_ACP, 0, name, -1, wname, 256);
		if (dst)
			join(path, dst, wname);
		if (flags & 2) {
			if (dst && !makeDirs(path)) {
				swprintf(g_error, 1024, L"Could not create the folder:\n%ls", path);
				ok = FALSE;
			} else
				ok = isoWalk(elba, esize, dst ? path : NULL, FALSE, bytes);
		} else if (!dst) {
			*bytes += esize;
		} else {
			HANDLE out = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
			if (out == INVALID_HANDLE_VALUE) {
				swprintf(g_error, 1024, L"Could not write\n%ls", path);
				ok = FALSE;
				break;
			}
			static BYTE buf[4 << 20];
			for (DWORD doneb = 0; doneb < esize && ok;) {
				DWORD n = esize - doneb < sizeof(buf) ? esize - doneb : sizeof(buf);
				DWORD rounded = (n + 2047) & ~2047u, wrote;
				if (!isoRead(elba + doneb / 2048, buf, rounded) && !isoRead(elba + doneb / 2048, buf, n))
					ok = FALSE;
				else if (!WriteFile(out, buf, n, &wrote, NULL) || wrote != n)
					ok = FALSE;
				doneb += n;
				progress(n);
			}
			CloseHandle(out);
			if (!ok)
				swprintf(g_error, 1024, L"Could not extract %ls from the GOG CD image (GAME.GOG).", wname);
		}
	}
	free(data);
	return ok;
}

static BOOL isoOpen(const wchar_t *file, DWORD *rootLba, DWORD *rootSize) {
	BYTE pvd[2048];
	g_iso = CreateFileW(file, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
	if (g_iso == INVALID_HANDLE_VALUE)
		return FALSE;
	if (!isoRead(16, pvd, 2048) || memcmp(pvd + 1, "CD001", 5)) {
		CloseHandle(g_iso);
		return FALSE;
	}
	*rootLba = *(DWORD *)(pvd + 156 + 2);
	*rootSize = *(DWORD *)(pvd + 156 + 10);
	return TRUE;
}

/* ---------- settings, shortcuts, uninstall entry ---------- */
static BOOL writeIni(void) {
	/* No savepath: the engine runs portable (scummvm.ini next to it) and saves
	 * to engine\Saved games, which the uninstaller knows about. */
	wchar_t path[MAX_PATH];
	join(path, g_dest, L"engine\\scummvm.ini");
	if (isFile(path))
		return TRUE; /* reinstall over an existing install: keep the player's settings */
	FILE *f = _wfopen(path, L"w");
	if (!f)
		return FALSE;
	fwprintf(f,
		L"[scummvm]\nenable_unsupported_game_warning=false\nconfirm_exit=false\ngui_return_to_launcher_at_exit=false\n"
		L"fullscreen=true\ngfx_mode=opengl\nstretch_mode=fit\naspect_ratio=true\nfiltering=false\n"
		L"gui_theme=scummremastered\nsubtitles=true\n\n"
		L"[%ls]\ngameid=%ls\ndescription=%ls\nengineid=ultima\nextra=\nplatform=pc\nlanguage=en\n"
		L"fluid_movement=true\ncamera_on_player=true\nhd_scale=2\ninterpolate=false\n%ls\n"
		L"[keymapper]\nkeymap_global_MENU=C+F5\n",
		g_game, g_game, g_name, wcscmp(g_game, L"regret") == 0 ? L"always_christmas=false\n" : L"");
	fclose(f);
	return TRUE;
}

static void makeShortcut(const wchar_t *lnk, const wchar_t *target, const wchar_t *workdir) {
	IShellLinkW *sl;
	if (FAILED(CoCreateInstance(&CLSID_ShellLink, NULL, CLSCTX_INPROC_SERVER, &IID_IShellLinkW, (void **)&sl)))
		return;
	IShellLinkW_SetPath(sl, target);
	IShellLinkW_SetWorkingDirectory(sl, workdir);
	IShellLinkW_SetDescription(sl, g_name);
	IPersistFile *pf;
	if (SUCCEEDED(IShellLinkW_QueryInterface(sl, &IID_IPersistFile, (void **)&pf))) {
		IPersistFile_Save(pf, lnk, TRUE);
		IPersistFile_Release(pf);
	}
	IShellLinkW_Release(sl);
}

static void shortcutPaths(wchar_t *desktop, wchar_t *startDir, wchar_t *startLnk) {
	wchar_t base[MAX_PATH], name[128];
	safeName(g_name, name, 128);
	wcscpy(g_linkName, name);
	SHGetFolderPathW(NULL, CSIDL_DESKTOPDIRECTORY, NULL, 0, base);
	swprintf(desktop, MAX_PATH, L"%ls\\%ls.lnk", base, name);
	SHGetFolderPathW(NULL, CSIDL_PROGRAMS, NULL, 0, base);
	swprintf(startDir, MAX_PATH, L"%ls\\Crusader Modern", base);
	swprintf(startLnk, MAX_PATH, L"%ls\\%ls.lnk", startDir, name);
}

static void uninstallKey(wchar_t *key) {
	swprintf(key, 256, L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\CrusaderModern_%ls", g_game);
}

static void registerUninstall(void) {
	wchar_t key[256], cmd[MAX_PATH * 2], icon[MAX_PATH];
	HKEY h;
	uninstallKey(key);
	if (RegCreateKeyExW(HKEY_CURRENT_USER, key, 0, NULL, 0, KEY_WRITE, NULL, &h, NULL) != ERROR_SUCCESS)
		return;
	swprintf(cmd, MAX_PATH * 2, L"\"%ls\\Uninstall.exe\" /uninstall", g_dest);
	swprintf(icon, MAX_PATH, L"%ls\\%ls", g_dest, g_launcher);
	wchar_t disp[200];
	swprintf(disp, 200, L"Crusader Modern (%ls)", g_name);
	RegSetValueExW(h, L"DisplayName", 0, REG_SZ, (BYTE *)disp, (DWORD)(wcslen(disp) + 1) * 2);
	RegSetValueExW(h, L"UninstallString", 0, REG_SZ, (BYTE *)cmd, (DWORD)(wcslen(cmd) + 1) * 2);
	RegSetValueExW(h, L"InstallLocation", 0, REG_SZ, (BYTE *)g_dest, (DWORD)(wcslen(g_dest) + 1) * 2);
	RegSetValueExW(h, L"DisplayIcon", 0, REG_SZ, (BYTE *)icon, (DWORD)(wcslen(icon) + 1) * 2);
	RegSetValueExW(h, L"Publisher", 0, REG_SZ, (BYTE *)L"Crusader Modern (fan project)", 60);
	DWORD one = 1;
	RegSetValueExW(h, L"NoModify", 0, REG_DWORD, (BYTE *)&one, 4);
	RegSetValueExW(h, L"NoRepair", 0, REG_DWORD, (BYTE *)&one, 4);
	RegCloseKey(h);
}

/* ---------- the install itself (worker thread) ---------- */
static DWORD WINAPI installThread(LPVOID unused) {
	(void)unused;
	wchar_t p[MAX_PATH], q[MAX_PATH], game[MAX_PATH];
	BOOL ok = TRUE;
	DWORD rootLba = 0, rootSize = 0;
	join(game, g_dest, L"game");

	/* Sizes for the progress bar. */
	wchar_t iso[MAX_PATH], flics[MAX_PATH];
	join(iso, g_gog, L"GAME.GOG");
	join(flics, g_gog, L"FLICS");
	BOOL haveIso = isFile(iso) && isoOpen(iso, &rootLba, &rootSize);
	ULONGLONG isoBytes = 0;
	if (haveIso)
		isoWalk(rootLba, rootSize, NULL, TRUE, &isoBytes);
	const wchar_t *gogDirs[] = { L"STATIC", L"SOUND", L"USECODE", L"FLICS", L"IDATA" };
	g_total = isoBytes;
	for (int i = 0; i < 5; i++) {
		join(p, g_gog, gogDirs[i]);
		g_total += treeSize(p);
	}
	join(p, g_payload, L"engine");
	g_total += treeSize(p);
	join(p, g_payload, L"hd");
	g_total += treeSize(p);

	/* 1. Cutscenes and CD-only data from GOG's CD image. */
	if (!makeDirs(game)) {
		swprintf(g_error, 1024, L"Could not create the folder:\n%ls", game);
		ok = FALSE;
	} else if (haveIso) {
		setStatus(L"Extracting the cutscenes from your GOG copy...", NULL);
		g_error[0] = 0;
		ok = isoWalk(rootLba, rootSize, game, TRUE, &isoBytes);
	} else if (isFile(iso) && !isDir(flics)) {
		swprintf(g_error, 1024, L"GAME.GOG in\n%ls\nis not a CD image this installer can read, so the cutscenes can't be extracted.", g_gog);
		ok = FALSE;
	}
	if (haveIso)
		CloseHandle(g_iso);
	/* 2. The installed (patched) game data, copied over the CD's versions. */
	for (int i = 0; ok && i < 5; i++) {
		join(p, g_gog, gogDirs[i]);
		if (!isDir(p))
			continue;
		setStatus(L"Copying game data: %ls", gogDirs[i]);
		join(q, game, gogDirs[i]);
		ok = copyTree(p, q);
	}
	/* 3. Engine, launcher, docs. */
	if (ok) {
		setStatus(L"Installing the engine...", NULL);
		join(p, g_payload, L"engine");
		join(q, g_dest, L"engine");
		ok = copyTree(p, q);
	}
	if (ok) {
		join(p, g_payload, L"launcher");
		ok = copyTree(p, g_dest);
	}
	if (ok) {
		join(p, g_payload, L"docs");
		if (isDir(p))
			ok = copyTree(p, g_dest);
	}
	/* 4. HD pack (optional). */
	join(p, g_payload, L"hd");
	if (ok && isDir(p)) {
		setStatus(L"Installing the HD pack (artwork and cutscenes)...", NULL);
		ok = copyTree(p, game);
	}
	/* 5. Settings, uninstaller, shortcuts. */
	if (ok && !writeIni()) {
		swprintf(g_error, 1024, L"Could not write the settings file in\n%ls\\engine", g_dest);
		ok = FALSE;
	}
	if (ok) {
		join(p, g_dest, L"Uninstall.exe");
		CopyFileW(g_selfExe, p, FALSE);
		wchar_t ini[MAX_PATH];
		join(q, g_payload, L"setup.ini");
		join(ini, g_dest, L"setup.ini");
		CopyFileW(q, ini, FALSE);
		registerUninstall();
		if (!g_noShortcuts) {
			wchar_t desk[MAX_PATH], sdir[MAX_PATH], slnk[MAX_PATH], target[MAX_PATH];
			CoInitialize(NULL);
			shortcutPaths(desk, sdir, slnk);
			join(target, g_dest, g_launcher);
			makeShortcut(desk, target, g_dest);
			makeDirs(sdir);
			makeShortcut(slnk, target, g_dest);
			CoUninitialize();
		}
	}
	g_ok = ok;
	if (g_wnd)
		PostMessageW(g_wnd, WM_APP, ok, 0);
	return 0;
}

/* ---------- progress window ---------- */
static LRESULT CALLBACK wndProc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
	if (msg == WM_APP) {
		if (wp) {
			wchar_t done[1024];
			swprintf(done, 1024,
				L"%ls is installed.\n\nStart it from the desktop shortcut \"%ls\" (or the Start menu).\n\n"
				L"Installed to:\n%ls\n\nThe original GOG game was not changed.",
				g_name, g_linkName, g_dest);
			message(done, MB_ICONINFORMATION);
		} else {
			wchar_t err[1400];
			swprintf(err, 1400, L"Installation failed.\n\n%ls", g_error[0] ? g_error : L"Unknown error.");
			message(err, MB_ICONERROR);
		}
		DestroyWindow(h);
		return 0;
	}
	if (msg == WM_CLOSE)
		return 0; /* don't close mid-copy */
	if (msg == WM_DESTROY) {
		PostQuitMessage(0);
		return 0;
	}
	return DefWindowProcW(h, msg, wp, lp);
}

static int runWithWindow(HINSTANCE inst) {
	INITCOMMONCONTROLSEX icc = { sizeof(icc), ICC_PROGRESS_CLASS };
	InitCommonControlsEx(&icc);
	WNDCLASSW wc = { 0 };
	wc.lpfnWndProc = wndProc;
	wc.hInstance = inst;
	wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1));
	wc.hCursor = LoadCursor(NULL, IDC_ARROW);
	wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
	wc.lpszClassName = L"CrusaderModernSetup";
	RegisterClassW(&wc);
	int w = 520, h = 150;
	g_wnd = CreateWindowW(wc.lpszClassName, APP_TITLE, WS_OVERLAPPED | WS_CAPTION | WS_MINIMIZEBOX,
						  (GetSystemMetrics(SM_CXSCREEN) - w) / 2, (GetSystemMetrics(SM_CYSCREEN) - h) / 2, w, h,
						  NULL, NULL, inst, NULL);
	HFONT font = (HFONT)GetStockObject(DEFAULT_GUI_FONT);
	g_status = CreateWindowW(L"STATIC", L"Preparing...", WS_CHILD | WS_VISIBLE, 16, 16, w - 48, 20, g_wnd, NULL, inst, NULL);
	SendMessageW(g_status, WM_SETFONT, (WPARAM)font, TRUE);
	g_bar = CreateWindowW(PROGRESS_CLASSW, NULL, WS_CHILD | WS_VISIBLE, 16, 48, w - 48, 22, g_wnd, NULL, inst, NULL);
	SendMessageW(g_bar, PBM_SETRANGE, 0, MAKELPARAM(0, 1000));
	ShowWindow(g_wnd, SW_SHOW);
	CreateThread(NULL, 0, installThread, NULL, 0, NULL);
	MSG m;
	while (GetMessageW(&m, NULL, 0, 0) > 0) {
		TranslateMessage(&m);
		DispatchMessageW(&m);
	}
	return 0;
}

/* ---------- uninstall ---------- */
static int uninstall(void) {
	wchar_t dir[MAX_PATH], ini[MAX_PATH], msg[1024], engineExe[MAX_PATH];
	wcscpy(dir, g_selfExe);
	PathRemoveFileSpecW(dir);
	join(ini, dir, L"setup.ini");
	join(engineExe, dir, L"engine\\CrusaderEngine.exe");
	/* The whole folder gets deleted: only do that to a real install. */
	if (!isFile(ini) || !isFile(engineExe)) {
		swprintf(msg, 1024, L"%ls\ndoesn't look like a Crusader Modern install folder, so nothing was removed.", dir);
		MessageBoxW(NULL, msg, APP_TITLE, MB_OK | MB_ICONERROR);
		return 1;
	}
	GetPrivateProfileStringW(L"setup", L"game", L"", g_game, 32, ini);
	GetPrivateProfileStringW(L"setup", L"name", L"Crusader", g_name, 128, ini);
	swprintf(msg, 1024, L"Remove Crusader Modern (%ls) from\n%ls ?\n\nYour GOG game is not touched.", g_name, dir);
	if (MessageBoxW(NULL, msg, APP_TITLE, MB_OKCANCEL | MB_ICONQUESTION) != IDOK)
		return 0;

	/* Saves: engine\Saved games (portable default), engine\Saves (older
	 * installs) and a savepath set inside the install folder. */
	wchar_t saveDirs[3][MAX_PATH], cfg[MAX_PATH], custom[MAX_PATH];
	int nSaveDirs = 0;
	join(saveDirs[nSaveDirs++], dir, L"engine\\Saved games");
	join(saveDirs[nSaveDirs++], dir, L"engine\\Saves");
	join(cfg, dir, L"engine\\scummvm.ini");
	GetPrivateProfileStringW(L"scummvm", L"savepath", L"", custom, MAX_PATH, cfg);
	if (custom[0] && !_wcsnicmp(custom, dir, wcslen(dir)) && _wcsicmp(custom, saveDirs[0]) && _wcsicmp(custom, saveDirs[1]))
		wcscpy(saveDirs[nSaveDirs++], custom);
	BOOL haveSaves = FALSE;
	for (int i = 0; i < nSaveDirs; i++)
		haveSaves |= isDir(saveDirs[i]) && treeSize(saveDirs[i]) > 0;

	if (haveSaves) {
		wchar_t docs[MAX_PATH], target[MAX_PATH], name[128];
		safeName(g_name, name, 128);
		SHGetFolderPathW(NULL, CSIDL_PERSONAL, NULL, 0, docs);
		swprintf(target, MAX_PATH, L"%ls\\Crusader Modern saves (%ls)", docs, name);
		swprintf(msg, 1024, L"Keep your saved games?\n\nYes: they are moved to\n%ls\nNo: they are deleted.", target);
		const int r = MessageBoxW(NULL, msg, APP_TITLE, MB_YESNOCANCEL | MB_ICONQUESTION);
		if (r == IDCANCEL)
			return 0;
		if (r == IDYES) {
			for (int i = 0; i < nSaveDirs; i++) {
				if (isDir(saveDirs[i]) && treeSize(saveDirs[i]) > 0 && !copyTree(saveDirs[i], target)) {
					swprintf(msg, 1024, L"Your saved games could not be copied to\n%ls\n\n%ls\n\nNothing was removed.", target, g_error);
					MessageBoxW(NULL, msg, APP_TITLE, MB_OK | MB_ICONERROR);
					return 1;
				}
			}
		}
	}
	wchar_t desk[MAX_PATH], sdir[MAX_PATH], slnk[MAX_PATH], key[256];
	shortcutPaths(desk, sdir, slnk);
	DeleteFileW(desk);
	DeleteFileW(slnk);
	RemoveDirectoryW(sdir); /* only if empty (the other game may still be installed) */
	uninstallKey(key);
	RegDeleteKeyW(HKEY_CURRENT_USER, key);
	MessageBoxW(NULL, L"Crusader Modern has been removed.", APP_TITLE, MB_OK | MB_ICONINFORMATION);
	/* The folder holds this exe, so remove it once we've exited (right after this). */
	wchar_t cmd[MAX_PATH * 3];
	swprintf(cmd, MAX_PATH * 3, L"cmd.exe /c ping -n 3 127.0.0.1 >nul & rmdir /s /q \"%ls\"", dir);
	STARTUPINFOW si = { sizeof(si) };
	PROCESS_INFORMATION pi;
	wchar_t sys[MAX_PATH];
	GetSystemDirectoryW(sys, MAX_PATH);
	SetCurrentDirectoryW(sys);
	if (CreateProcessW(NULL, cmd, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, sys, &si, &pi)) {
		CloseHandle(pi.hThread);
		CloseHandle(pi.hProcess);
	}
	return 0;
}

/* ---------- entry ---------- */
int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, PWSTR cmdline, int show) {
	(void)prev; (void)show; (void)cmdline;
	int argc;
	wchar_t **argv = CommandLineToArgvW(GetCommandLineW(), &argc);
	GetModuleFileNameW(NULL, g_selfExe, MAX_PATH);
	BOOL doUninstall = FALSE;
	for (int i = 1; i < argc; i++) {
		if (!_wcsicmp(argv[i], L"/gog") && i + 1 < argc) wcscpy(g_gog, argv[++i]);
		else if (!_wcsicmp(argv[i], L"/dest") && i + 1 < argc) wcscpy(g_dest, argv[++i]);
		else if (!_wcsicmp(argv[i], L"/quiet")) g_quiet = TRUE;
		else if (!_wcsicmp(argv[i], L"/noshortcuts")) g_noShortcuts = TRUE;
		else if (!_wcsicmp(argv[i], L"/uninstall")) doUninstall = TRUE;
	}
	if (doUninstall)
		return uninstall();

	CoInitialize(NULL);
	wchar_t dir[MAX_PATH], ini[MAX_PATH];
	wcscpy(dir, g_selfExe);
	PathRemoveFileSpecW(dir);
	join(g_payload, dir, L"files");
	join(ini, g_payload, L"setup.ini");
	if (!isFile(ini)) {
		message(L"The \"files\" folder is missing.\n\nPlease unzip the whole download first, then run the installer from the unzipped folder.", MB_ICONERROR);
		return 1;
	}
	GetPrivateProfileStringW(L"setup", L"game", L"remorse", g_game, 32, ini);
	GetPrivateProfileStringW(L"setup", L"name", L"Crusader", g_name, 128, ini);
	GetPrivateProfileStringW(L"setup", L"gogid", L"", g_gogid, 32, ini);
	GetPrivateProfileStringW(L"setup", L"launcher", L"Crusader.exe", g_launcher, 128, ini);
	{
		wchar_t a[MAX_PATH], b[MAX_PATH], c[MAX_PATH];
		shortcutPaths(a, b, c); /* fills g_linkName */
	}

	/* Where's the GOG game? */
	if (g_gog[0] && !validGog(g_gog)) {
		message(L"The folder given with /gog doesn't contain the GOG game.", MB_ICONERROR);
		return 1;
	}
	if (!g_gog[0] && !findGog()) {
		wchar_t text[600];
		swprintf(text, 600,
			L"Couldn't find %ls from GOG automatically.\n\nIf it isn't installed yet, install it from GOG first.\n\n"
			L"Otherwise click OK and choose the folder you installed it to (the one containing GAME.GOG).",
			g_name);
		if (g_quiet || MessageBoxW(NULL, text, APP_TITLE, MB_OKCANCEL | MB_ICONINFORMATION) != IDOK)
			return 1;
		for (;;) {
			if (!pickFolder(L"Choose the GOG install folder (it contains GAME.GOG and STATIC)", g_gog))
				return 1;
			if (validGog(g_gog))
				break;
			MessageBoxW(NULL, L"That folder doesn't look like the GOG game (no STATIC\\SHAPES.FLX or GAME.GOG). Please choose again.", APP_TITLE, MB_OK | MB_ICONWARNING);
		}
	}

	/* Where to install? */
	if (!g_dest[0]) {
		wchar_t base[MAX_PATH];
		SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, base);
		const wchar_t *sub = wcscmp(g_game, L"regret") == 0 ? L"No Regret" : L"No Remorse";
		swprintf(g_dest, MAX_PATH, L"%ls\\Programs\\Crusader Modern\\%ls", base, sub);
		if (!g_quiet) {
			wchar_t text[1600];
			swprintf(text, 1600,
				L"Install Crusader Modern for %ls?\n\nGOG game found at:\n%ls\n(it won't be changed)\n\nInstall to:\n%ls\n\n"
				L"Yes = install here\nNo = choose a different folder\nCancel = quit",
				g_name, g_gog, g_dest);
			int r = MessageBoxW(NULL, text, APP_TITLE, MB_YESNOCANCEL | MB_ICONQUESTION);
			if (r == IDCANCEL)
				return 0;
			if (r == IDNO) {
				wchar_t pick[MAX_PATH];
				if (!pickFolder(L"Choose where to install Crusader Modern (a new folder is made inside it)", pick))
					return 0;
				swprintf(g_dest, MAX_PATH, L"%ls\\Crusader Modern %ls", pick, sub);
			}
		}
	}
	/* Uninstalling deletes the whole install folder, so never install into
	 * one that holds anything but an earlier install. */
	{
		wchar_t oldIni[MAX_PATH];
		join(oldIni, g_dest, L"setup.ini");
		if (isDir(g_dest) && !dirEmpty(g_dest) && !isFile(oldIni)) {
			wchar_t text[600];
			swprintf(text, 600, L"The install folder\n%ls\nalready contains other files. Please choose an empty folder.", g_dest);
			message(text, MB_ICONERROR);
			return 1;
		}
	}
	if (!makeDirs(g_dest)) {
		message(L"Could not create the install folder.", MB_ICONERROR);
		return 1;
	}
	if (g_quiet) {
		/* No window: run the steps inline. */
		g_wnd = NULL;
		HANDLE t = CreateThread(NULL, 0, installThread, NULL, 0, NULL);
		WaitForSingleObject(t, INFINITE);
		CloseHandle(t);
		if (!g_ok)
			message(g_error[0] ? g_error : L"Installation failed.", MB_ICONERROR);
		return g_ok ? 0 : 1;
	}
	return runWithWindow(inst);
}
