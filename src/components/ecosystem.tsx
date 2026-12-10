import Link from "next/link";

const ecosystem = [
  ["Biconomy", "biconomy.jpeg", "Nexus smart accounts", "biconomy"],
  ["Rhinestone", "rhinestone.png", "Modules & tooling", "erc-7579"],
  ["ZeroDev", "zerodev.png", "Kernel smart accounts", "erc-7579"],
  ["Safe", "safe.png", "Safe7579 adapter", "erc-7579"],
  ["Pimlico", "pimlico.png", "Account abstraction infrastructure", "erc-7579"],
  ["WalletConnect", "walletconnect.jpg", "Wallet connectivity", "erc-7579"],
  ["Etherspot", "etherspot.jpg", "Prime smart accounts", "erc-7579"],
] as const;

export function EcosystemStrip() {
  return (
    <section className="ecosystem-strip" aria-label="ERC-7579 ecosystem references">
      <Link className="ecosystem-caption" href="/docs#erc-7579"><span>ERC-7579</span><small>Modular account ecosystem</small></Link>
      <div className="ecosystem-logos">
        {ecosystem.map(([name, file, description, anchor]) => (
          <Link key={name} href={"/docs#" + anchor} title={name + " · " + description}>
            <img src={"/ecosystem/" + file} alt={name + " official logo"} width={22} height={22} loading="eager" />
            <span>{name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
