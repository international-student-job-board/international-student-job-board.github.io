
{
  # Milindi's International Student Job Board To Get Started Up For Start Ups
  description = "M.I.S.J.B.T.G.S.U.F.S.U.com";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = {
    nixpkgs, flake-utils, ...
  }: flake-utils.lib.eachDefaultSystem (
    system:
    let
      overlays = [
        # (import rust-overlay)
        # tracyOverlay
      ];
      pkgs = import nixpkgs { inherit system overlays; };
    # placeholder
    in
    {
      devShells.default =
        with pkgs;
        mkShell {
          buildInputs = [
            nodejs_26
          ];
          env = {
          };

          shellHook = ''
          '';
        };
    }
  );
}
