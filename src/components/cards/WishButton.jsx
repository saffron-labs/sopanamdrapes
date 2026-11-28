import { useShop } from '../../context/ShopContext';
import { HeartIcon } from '../icons';

export function WishButton({ id, name }) {
  const { wish, toggleWish } = useShop();
  return (
    <button
      className="wish-btn"
      type="button"
      aria-pressed={wish.has(id)}
      aria-label={`Save ${name} to wishlist`}
      onClick={() => toggleWish(id)}
    >
      <HeartIcon />
    </button>
  );
}
