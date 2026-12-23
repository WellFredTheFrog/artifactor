Kind: site. Several pages that belong together: publish them as files (`index.html`, `menu.html`, `css/site.css`) with ordinary relative links. Shared CSS in one file.
- Navigation names things people look for, five items at most, and shows where you are.
- The home page does the main job itself: prices, times, the address, the booking button. It doesn't only point elsewhere.
- The first screen has one large thing: the product, the place, the day's times, drawn or set in type as big as it will go, on a colour that's theirs.
- Each page has its own composition; only the type, colour and header repeat. Give it a `404.html`.
- Every page of the site is measured after publishing, and the first screens of up to six come back in one picture. `look` with `path: "menu.html"` opens one properly.
- For client-side routes set `"spa": true` in the manifest.
