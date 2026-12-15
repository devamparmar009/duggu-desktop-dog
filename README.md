# Duggu on your desktop

A small, fluffy white dog who lives on your Windows taskbar. He walks, runs, sits, naps and loves a head scratch.

![Duggu on a taskbar: standing, running, looking at you and asleep](docs/preview.png)

## Install (about 2 minutes, no technical skills needed)

**You need:** a Windows 10 or Windows 11 PC (64-bit) and about 450 MB of free space.

1. **Download the installer.** Click this link: [**Duggu-Setup.exe**](https://github.com/devamparmar009/duggu-desktop-dog/releases/latest/download/Duggu-Setup.exe) (145 MB).
   If your browser says the file "isn't commonly downloaded", that is normal for a new app. In Edge click the three dots, then **Keep**, then **Keep anyway**. In Chrome click **Keep** (or the arrow, then **Keep**).
2. **Open it.** Open your **Downloads** folder and double-click **Duggu-Setup.exe**.
3. **Windows will show a blue box: "Windows protected your PC".** Click **More info**, then click **Run anyway**.
   This box appears for every app whose maker has not bought a paid certificate from Microsoft. Duggu's makers have not, so Windows does not know it yet. Nothing is wrong. The full source code is in this repository for anyone to read.
4. **Wait a few seconds.** The installer asks nothing. When it finishes, Duggu starts by himself and appears just above your taskbar. The first start can take about 5 seconds.

That is all. There is also a **Duggu** shortcut on your desktop and in the Start menu for next time.

## How to use Duggu

| You do this | Duggu does this |
| --- | --- |
| Click an **empty part of your desktop** (the wallpaper) | He runs along the taskbar to that spot. He trots if it is close. |
| Click **him** | He turns to face you and enjoys a head scratch. |
| **Double-click him** | He barks twice. |
| Click anywhere in a **window, or on the taskbar** | Nothing. He never reacts while you are working. |
| Leave him alone | He wanders a little, sits, lies down and eventually falls asleep. A click wakes him. |

If you have lots of windows open and cannot see your wallpaper, press the **Windows key + D** to show the desktop, then click an empty spot.

## The Duggu menu

Duggu has a small face icon near the clock at the bottom right of the screen (the "system tray"). Click it to open his menu.
If you cannot see it, click the little **up arrow ^** next to the clock to show hidden icons. You can drag the Duggu icon from there onto the taskbar to keep it visible.

- **Say hi** makes him come and look at you.
- **Make him bark** does what it says.
- **Nap time** sends him to sleep right now.
- **Size** (small, medium, large) changes how big he is.
- **Bark sound** turns the barking sound on or off. It is off to begin with.
- **Start with Windows** makes him appear every time you turn on your PC.
- **Quit** closes Duggu. Open him again from the Start menu or the desktop shortcut.

## Uninstall

- **Windows 11:** Settings, then **Apps**, then **Installed apps**, find **Duggu**, click the three dots, then **Uninstall**.
- **Windows 10:** Settings, then **Apps**, find **Duggu**, click it, then **Uninstall**.

This removes the app and his saved settings.

## If something goes wrong

**I cannot see him.**
Wait 10 seconds after opening. Look just above the taskbar along the bottom of your main screen. If the taskbar hides itself, he stands at the very bottom of the screen. Check the tray for his face icon (see above). If there is no icon, open the Start menu, type **Duggu**, and open it.

**He does not run when I click.**
Click an empty part of the wallpaper, not a window, icon or the taskbar. If you have several screens, he lives on your main screen only.

**There are two Duggus, or he looks stuck.**
Right-click or click the tray icon, choose **Quit**, then open Duggu again from the Start menu.

**My antivirus complains.**
To notice a click on the desktop, Duggu listens for mouse clicks and asks Windows whether the click landed on the desktop. That is the reason some security programs raise a flag. Duggu does not record what you type, does not look at your screen, and never connects to the internet. If your antivirus blocks it, you can allow it, or simply not install it.

**It says "unknown publisher" again.**
Click **More info**, then **Run anyway**, as in step 3 above.

## Privacy

No account, no internet connection, no tracking. The only thing saved is your choices from the menu, in `%APPDATA%\Duggu`.

## Pictures

Duggu's pictures and animations are in `app/assets`. They are included only so the app can run. Please do not repackage them as your own or use them for something else. The source code is under the MIT license (see `LICENSE`).

## For developers

See [DEVELOPING.md](DEVELOPING.md).
