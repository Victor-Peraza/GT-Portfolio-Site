# Georgia Tech Portfolio

[Visit Victor Peraza’s portfolio](https://victor-peraza.github.io/georgia-tech/)

The Tech Square scene combines Blender animation with browser playback. Open the curtains, then use the clay street signs to explore Projects, Bio, and Contact. Select the robot to change the lighting.

## Run locally

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1` and open [the portfolio](http://127.0.0.1:8000/). The site uses static files and requires no build step.

## Repository layout

| Location | Contents |
| --- | --- |
| `index.html` | Page structure, project content and dialog navigation |
| `scripts/` | Scene playback, curtain, image loading, worker, desk and monitor |
| `styles/` | Layout, scene composition, curtain and monitor styles |
| `assets/stage/` | Day and night scenes, fallback image and backdrop |
| `assets/curtain/` | Phone and desktop curtain artwork |
| `assets/signs/` | Day and night tilt sheets |
| `assets/idle/` | Desk, grooming, meow and lighting transition sheets |
| `assets/stories/` | Dark Racer yellowjacket chase, landing and UFO foregrounds |
| `assets/video/` | Animation reels and idle clock |
| `assets/audio/` | Cat sounds and light switch |
| `assets/projects/` | Gallery preview and reduced-motion still |

Keep browser asset paths relative to the page so the site works under the repository path on GitHub Pages. CSS image URLs resolve relative to `styles/`.
