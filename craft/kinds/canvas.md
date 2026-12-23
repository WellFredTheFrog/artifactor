## Canvas kit

`<script src="/_kit/canvas.js"></script>` lays frames out on a surface people can pan and zoom: for comparing screens, brand sheets, storyboards.
```html
<af-canvas>
  <af-frame name="Home, phone" width="390" height="844">…real HTML…</af-frame>
  <af-frame name="Home, desktop" width="1440" height="900" row="2">…</af-frame>
</af-canvas>
```
Frames flow left to right in rows. Each holds live HTML at its true size, so build the actual screens, not pictures of them. Show real alternatives: different structures, not one layout in three colours.
