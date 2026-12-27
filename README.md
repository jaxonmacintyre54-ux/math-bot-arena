# Math Bot Arena

A responsive browser recreation based on the supplied gameplay recording.

## Play
Open the repository's GitHub Pages URL after the **Deploy to GitHub Pages** workflow completes.

## Controls
- **Enter the Arena** starts a match. Select bot types on the opening screen.
- **Function** mode accepts equations such as `8*sin(x/3)`, `x^2/8`, `abs(x)-4`, and `sin(x)+cos(2*x)`.
- **Parametric** mode accepts `x(t)` and `y(t)`, for example `8*cos(t)` and `8*sin(t)`.
- **Fire** draws a custom path in the arena.
- **Pause**, **Reset**, **+ Bot**, and **Speed** control the simulation.
- Tap a bot in the arena to select it for equation launches.

## Bot strategies
Peace Bot, ZigZag Bot, Parametric Bot, Gibbs Bot, Orbit Bot, and Polynomial Bot have different movement and path styles. Bots move autonomously, steer away from circular obstacles, and launch trajectories at opponents.

## Hosting
The repository includes a GitHub Actions workflow for GitHub Pages. In **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions** if Pages is not already enabled.

The game is self-contained and has no external runtime dependencies.
