import { ornSrc, sareeSrc } from '../../data/catalog';

/** A saree photo: img/<id>.jpg, or a named shot such as img/<id>-detail.jpg. */
export function SareeImg({ id, shot, alt = '', className }) {
  return (
    <img
      className={className}
      src={sareeSrc(id, shot)}
      alt={alt}
      width="1600"
      height="2000"
      loading="lazy"
    />
  );
}

/** An ornament photo (small crop): img/orn/<id>-s.jpg */
export function OrnImg({ id, alt = '', ...rest }) {
  return <img src={ornSrc(id)} alt={alt} {...rest} />;
}
