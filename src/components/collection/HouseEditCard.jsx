import { Link } from 'react-router-dom';

/** One of the carved "House Edit" cards. */
export function HouseEditCard({ edit, home = false, index }) {
  return (
    <Link className="house-popout-card" to={edit.to} data-world={home ? edit.key : undefined} aria-label={`${edit.name} ${edit.sub}`} style={index === undefined ? undefined : { '--i': index }}>
      <div className="house-popout-art">
        <img src={edit.img} alt={`${edit.name} ${edit.sub}`} width="800" height="1320" loading={home ? 'eager' : 'lazy'} decoding="async" />
      </div>
    </Link>
  );
}
