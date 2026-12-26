/** Full-height page canvas. The paper colour itself comes from the body. */
export default function BackgroundWrapper({ children }) {
  return <div className="relative min-h-screen w-full">{children}</div>;
}
