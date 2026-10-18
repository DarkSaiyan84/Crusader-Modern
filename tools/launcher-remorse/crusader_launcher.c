/*
 * Crusader.exe - starts the bundled Crusader engine (a ScummVM build) straight
 * into Crusader: No Remorse, with no launcher screens.
 *
 * Layout next to this exe:
 *   engine\CrusaderEngine.exe (+ DLLs, engine\scummvm.ini for portable settings)
 *   game\              (Crusader: No Remorse data files)
 */
#include <windows.h>
#include <shlwapi.h>
#include <stdio.h>

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, PWSTR cmdline, int show) {
	wchar_t dir[MAX_PATH], exe[MAX_PATH], args[3 * MAX_PATH], gamedir[MAX_PATH], enginedir[MAX_PATH];
	(void)inst; (void)prev; (void)show;

	GetModuleFileNameW(NULL, dir, MAX_PATH);
	PathRemoveFileSpecW(dir);

	swprintf(enginedir, MAX_PATH, L"%ls\\engine", dir);
	swprintf(exe, MAX_PATH, L"%ls\\CrusaderEngine.exe", enginedir);
	swprintf(gamedir, MAX_PATH, L"%ls\\game", dir);

	if (GetFileAttributesW(exe) == INVALID_FILE_ATTRIBUTES) {
		MessageBoxW(NULL, L"The engine folder is missing (engine\\CrusaderEngine.exe).",L"Crusader", MB_ICONERROR);
		return 1;
	}
	if (GetFileAttributesW(gamedir) == INVALID_FILE_ATTRIBUTES) {
		MessageBoxW(NULL, L"The game folder is missing (game\\).", L"Crusader", MB_ICONERROR);
		return 1;
	}

	/* Widescreen: match the game's logical width to the monitor's shape (height
	 * stays 480), unless "widescreen=false" is set in the game's settings. */
	{
		wchar_t ini[MAX_PATH], ws[16], wbuf[16];
		int sw, sh, width = 640;
		SetProcessDPIAware();
		sw = GetSystemMetrics(SM_CXSCREEN);
		sh = GetSystemMetrics(SM_CYSCREEN);
		swprintf(ini, MAX_PATH, L"%ls\\scummvm.ini", enginedir);
		GetPrivateProfileStringW(L"remorse", L"widescreen", L"true", ws, 16, ini);
		if (_wcsicmp(ws, L"false") != 0 && sw > 0 && sh > 0) {
			width = (int)(480.0 * sw / sh / 2.0 + 0.5) * 2;
			if (width < 640) width = 640;
			if (width > 1280) width = 1280;
		}
		swprintf(wbuf, 16, L"%d", width);
		WritePrivateProfileStringW(L"remorse", L"width", wbuf, ini);
		WritePrivateProfileStringW(L"remorse", L"height", L"480", ini);
	}

	/* Extra arguments given to Crusader.exe are passed through (e.g. --no-fullscreen). */
	swprintf(args, sizeof(args) / sizeof(args[0]), L"\"%ls\" --path=\"%ls\" %ls remorse",
	         exe, gamedir, cmdline ? cmdline : L"");

	STARTUPINFOW si = { sizeof(si) };
	PROCESS_INFORMATION pi;
	if (!CreateProcessW(exe, args, NULL, NULL, FALSE, 0, NULL, enginedir, &si, &pi)) {
		MessageBoxW(NULL, L"Could not start the Crusader engine.", L"Crusader", MB_ICONERROR);
		return 1;
	}
	CloseHandle(pi.hThread);
	CloseHandle(pi.hProcess);
	return 0;
}
