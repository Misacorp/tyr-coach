# Speaking instead of writing

The owner's wish on 26 December 2026: a player says what they noticed, in Finnish or English, and the browser writes it down. Nothing spoken leaves the computer. Nothing of this is built. The numbers below come from the pages of the makers and were not measured here.

## What could do it

| Tool | Finnish | Size | Runs in | Remark |
| --- | --- | --- | --- | --- |
| **Parakeet**, compressed to 4 bits | 9.2% wrong words in the full model, English 3.6% | About 500 MB | Browsers with WebGPU | First to try. License CC BY 4.0, so name the maker |
| Whisper large v3 turbo, compressed | Yes | About 560 MB | Browsers with WebGPU | Second choice. License MIT |
| Speech recognition of Chrome and Edge on the device | No | | | Dropped |
| Speech recognition of Firefox on the device | Yes | About 785 MB | Firefox 160 and later | Few players use it |
| Dictation in Windows (Win and H) | Yes | None | Every text box, today | Sends the sound to Microsoft, so it breaks the rule above |
| Dictation in macOS | Yes | None | Every text box, today | On the device with Apple's own chips |

## What stands in the way

- **Not inside Discord.** An Activity apparently gets no microphone. So this is for the web page.
- **The download.** Nobody should load 500 MB without a question first. Cloudflare serves files of at most 25 MB, so the model would come from its makers' place at Hugging Face. The rules in `public/_headers` forbid other servers and the microphone today.
- **The game needs the graphics card too.** Write down speech after a match and not during one.
- **Names.** "Maul", "Helio" and "Wind Valley" in a Finnish sentence are hard for every model. A list of our names can repair some.

## The trial before anything is built

1. The owner records 20 clips of up to a minute: 10 in Finnish with the names of the game, and 10 in English. They stay outside this checkout.
2. A page on this computer writes them down with Parakeet, then with Whisper.
3. Count wrong words, wrong names and seconds.

| Result | Then |
| --- | --- |
| At most 15% wrong words in Finnish, at least 80% of the names right, a minute of speech in under 10 seconds | Build it, as a button in the drawer. The text can be corrected before saving |
| More than 25% wrong words, or the game stutters | Leave it, and look again in a year |
| Between | Correct names with our list, and count again |
