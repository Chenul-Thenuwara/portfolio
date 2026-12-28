import LightSwitch from "./LightSwitch";

export default function Footer() {
  return (
    <footer className="site-footer">
      <p className="last-one">Last one out, please switch off the light.</p>
      <LightSwitch size="large" />
      <p className="footer-links">
        Chenul Thenuwara
        <a href="https://github.com/Chenul-Thenuwara">GitHub</a>
        <a href="https://www.linkedin.com/in/chenul-thenuwara">LinkedIn</a>
      </p>
    </footer>
  );
}
